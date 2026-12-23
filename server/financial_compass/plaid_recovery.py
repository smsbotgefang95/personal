"""Check the seven existing feeds. Only the separate, Trial-attested path can refresh."""
import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import re
import resource
import sys
import time

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import plaid_worker as w
else:
    from . import plaid_worker as w


PATHS = {"transactions": "/transactions/refresh", "investments": "/investments/refresh"}
PROOF_SECONDS = 300
COOLDOWN = 4 * 3600


def instant(value):
    try:
        dt = datetime.fromisoformat(value)
        if dt.tzinfo is not None:
            return dt.timestamp()
    except (TypeError, ValueError, OverflowError):
        pass
    raise w.Error("invalid-update-time")


def validate_trial(config, now, proof):
    # A live Dashboard observation comes from the local Codex task. The API
    # does not expose billing tier. Never cache a standing Trial authorization.
    client = config.get("client_id")
    if (config.get("env") != "production" or not isinstance(proof, dict)
            or proof.get("plan") != "Free trial" or not isinstance(client, str)
            or not re.fullmatch("[a-f0-9]{24}", client)
            or proof.get("client_suffix") != client[-12:]
            or not 0 <= now.timestamp() - instant(proof.get("checked_at")) <= PROOF_SECONDS):
        raise w.Error("verify-current-free-trial")
    targets = proof.get("eligible")
    if (not isinstance(targets, dict) or not targets
            or not set(targets) <= {name for name, _ in w.PROVIDERS.values()}):
        raise w.Error("invalid-recovery-scope")
    for failure in targets.values():
        if instant(failure) > instant(proof["checked_at"]):
            raise w.Error("invalid-recovery-scope")


def request(config, item, kind):
    if w.PROVIDERS[item["institution_id"]][1] != kind:
        raise w.Error("wrong-refresh-product")
    path = PATHS[kind]
    return w._transport(config, item, {path})(path, {})


def inspect_feed(call, previous, i, kind, now):
    meta = call("/item/get", {})
    item = w.source._item(meta, previous["item"])
    if item["institution_id"] != i or kind not in (item.get("billed_products") or []):
        raise w.Error("product-not-enabled")
    expires = item.get("consent_expiration_time")
    if expires is not None and instant(expires) <= now.timestamp():
        raise w.Error("consent-expired")
    status = meta.get("status") or {}
    product = status.get(kind) or {}
    good = product.get("last_successful_update")
    bad = product.get("last_failed_update")
    if good is None and bad is None:
        raise w.Error("no-update-time")
    if good is not None and instant(good) > now.timestamp() + 60:
        raise w.Error("invalid-update-time")
    if bad is not None and instant(bad) > now.timestamp():
        raise w.Error("invalid-update-time")
    if bad and (not good or instant(bad) > instant(good)):
        return bad, good
    return None, good


def read_recovered(store, state, call, i, kind, now, failure):
    data = w.source.fetch(call, state["sources"][i], kind, now.date())
    if (w.source_health(data, now) != "ok"
            or instant(data["status"][kind]["last_successful_update"]) <= instant(failure)):
        raise w.Error("recovery-unconfirmed")
    w.record_snapshot(state, i, data, now, scheduled=False, recovery=True)
    store.save(state)


def run(store, state, config, now, proof=None):
    """Run under the same lock as the importer. Output no balances, credentials or Item IDs."""
    started = time.monotonic()
    if not state or config.get("env") != "production":
        raise w.Error("no-production-import")
    if proof is not None:
        validate_trial(config, now, proof)
    out = {"checked_at": w.stamp(now), "healthy": [], "eligible": {}, "requested": [],
           "recovered": [], "pending": {}, "issues": {}}
    for i, (name, kind) in w.PROVIDERS.items():
        if proof is not None and name not in proof["eligible"]:
            continue
        try:
            item = w.configured_item(state, config, i)
            previous = state["sources"][i]
            if previous["item"]["item_id"] != state["ids"][i]:
                raise w.Error("identity-changed")
            call = w.client(config, item)
            failed, good = inspect_feed(call, previous, i, kind, now)
            prior = state.get("refreshes", {}).get(i)
            saved_status = previous.get("status", {}).get(kind) or {}
            if not failed:
                # A bank can also recover without our intervention.
                target = None
                if prior and prior["result"] != "recovered":
                    target = prior["failure"]
                if w.source_health(previous, now) == "failed-after-success":
                    target = saved_status["last_failed_update"]
                if target:
                    if instant(good) <= instant(target):
                        raise w.Error("recovery-unconfirmed")
                    read_recovered(store, state, call, i, kind, now, target)
                    out["recovered"].append(name)
                elif now.timestamp() - instant(good) > 48 * 3600:
                    out["issues"][name] = "over-48h"
                else:
                    out["healthy"].append(name)
                continue
            saved_good = saved_status.get("last_successful_update")
            if saved_good and instant(saved_good) >= instant(failed):
                raise w.Error("out-of-order-status")
            if prior and instant(failed) <= instant(prior["failure"]):
                out["pending"][name] = prior["result"]
                continue
            if prior and now.timestamp() - instant(prior["requested_at"]) < COOLDOWN:
                out["pending"][name] = "cooldown"
                continue
            if proof is None:
                out["eligible"][name] = failed
                continue
            if proof["eligible"][name] != failed:
                raise w.Error("failure-changed")
            # Reserve before sending. A timeout or crash is not permission to replay.
            receipt = {"product": kind, "failure": failed,
                       "requested_at": w.stamp(now), "result": "uncertain"}
            if now.timestamp() + time.monotonic() - started - instant(proof["checked_at"]) > PROOF_SECONDS:
                raise w.Error("trial-check-expired")
            state.setdefault("refreshes", {})[i] = receipt
            store.save(state)
            try:
                response = request(config, item, kind)
                if isinstance(response, dict) and response.get("request_id"):
                    receipt["result"] = "accepted"
                    out["requested"].append(name)
                else:
                    out["issues"][name] = "uncertain"
            except w.Error as exc:
                reason = str(exc)
                if re.fullmatch("[A-Z0-9_]{2,80}", reason):
                    receipt["result"] = reason
                out["issues"][name] = receipt["result"]
            except (OSError, ValueError):
                out["issues"][name] = "uncertain"
            store.save(state)
        except w.Error as exc:
            out["issues"][name] = str(exc)
        except (KeyError, TypeError, ValueError, AttributeError, OverflowError):
            out["issues"][name] = "invalid-feed"
    return out


def main():
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("command", choices=("check", "refresh"))
    args = parser.parse_args()
    proof = None
    if args.command == "refresh":
        proof = json.loads(sys.stdin.buffer.read(8193))
        if not isinstance(proof, dict):
            raise w.Error("missing-trial-check")
    store = w.storage.PlaidStore()
    with store.locked():
        result = run(store, store.load(), w.read_config(), datetime.now(w.EASTERN), proof)
    print(json.dumps(result, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except w.storage.Busy:
        sys.exit("Plaid import already running.")
    except w.Error as exc:
        sys.exit("Check required: " + str(exc))
    except Exception:
        sys.exit("Unable to complete the Plaid recovery check.")

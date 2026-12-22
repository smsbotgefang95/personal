"""Daily, read-only sync. All callers for an environment share one lock."""
from datetime import datetime, timedelta
import secrets
import time
from zoneinfo import ZoneInfo

from .intuit import Intuit, IntuitError, ProductionIntuit
from .storage import Store, ProductionStore

EASTERN = ZoneInfo("America/New_York")
RESOURCES = ("CompanyInfo", "ProfitAndLoss", "BalanceSheet")
RECONNECT = ("reauthorize", "credentials", "unauthorized")


def cycle(timestamp):
    """The latest 06:00 Eastern run due, even across DST, sleep and login."""
    local = datetime.fromtimestamp(timestamp, EASTERN)
    day = local.date() if local.hour >= 6 else local.date() - timedelta(days=1)
    return day.isoformat()


def token_pair(grant, issued):
    return {
        "access": grant["access_token"],
        "refresh": grant["refresh_token"],
        "access_until": issued + grant["expires_in"],
        "refresh_until": issued + grant["x_refresh_token_expires_in"],
    }


def summary(state, *, environment="sandbox"):
    """No financial values, URLs, identifiers or exception text in status."""
    if state is None:
        return [f"Waiting for {environment} authorization."]
    if state.get("format") == ProductionStore.record_format:
        environment = "production"
    if state.get("connection") == "disconnect_pending":
        return [f"{environment.title()} sync paused. Disconnect is unconfirmed. Run disconnect again."]
    if state.get("connection") == "disconnected":
        return [f"{environment.title()} disconnected. Sync is paused until you reconnect.",
                "The previous encrypted snapshot is retained on this Mac."]
    lines = []
    failure = state.get("failure")
    if failure:
        if failure["kind"] in RECONNECT:
            lines.append(f"Reconnect the {environment} company to resume syncing.")
        else:
            lines.append("Sync incomplete. The scheduled worker will retry.")
    snapshot = state.get("snapshot")
    if snapshot:
        local = datetime.fromtimestamp(snapshot["completed"], EASTERN)
        lines.append("Last complete sync on " + local.strftime("%b %d, %Y at %I:%M %p %Z"))
        lines.append("Company profile loaded.")
        for resource, label in (("ProfitAndLoss", "Profit and Loss"), ("BalanceSheet", "Balance Sheet")):
            count = len(snapshot["data"][resource]["Rows"].get("Row", []))
            lines.append(f"{label} loaded with {count} top-level rows.")
        captured = sum(bool(tid) for tid in snapshot["trace_ids"].values())
        lines.append(f"Intuit trace IDs captured for {captured} of 3 reads.")
    return lines


class Sync:
    def __init__(self, store=None, client=None, clock=time.time):
        self.store = store or Store()
        live = isinstance(self.store, ProductionStore)
        expected = ProductionIntuit if live else Intuit
        if (client is Intuit or client is ProductionIntuit) and client is not expected:
            raise ValueError("Wrong QuickBooks environment")
        self.client = client or expected
        self.clock = clock
        self._authorization_generation = None

    def disconnect(self):
        """Stop all reads durably before requesting revocation from Intuit."""
        with self.store.locked():
            state = self.store.load()
            if state is None:
                return "unconfigured"
            if state.get("connection") == "disconnected":
                return "disconnected"
            refresh = state["tokens"]["refresh"]
            if state.get("connection") != "disconnect_pending":
                state.update(connection="disconnect_pending", tokens={"refresh": refresh},
                             generation=secrets.token_hex(16))
                state.pop("failure", None)
                self.store.save(state)
            # Only an explicit disconnect can use the remaining token. If the
            # request or final save is interrupted the scheduler stays paused.
            try:
                api = self.client(state["client_id"], state["client_secret"])
                trace = api.revoke(refresh)
            except IntuitError:
                return "disconnect_pending"
            del state["tokens"]
            state.update(connection="disconnected", revoked_at=self.clock(), revoke_trace_id=trace)
            self.store.save(state)
            return "disconnected"

    def _check_authorization(self, state, reconnect):
        if (self._authorization_generation is not None and
                self._authorization_generation != (state or {}).get("generation", "")):
            raise ValueError("Connection changed during sign-in")
        if state and state.get("connection") == "disconnect_pending":
            raise ValueError("Run disconnect again before signing in")
        if reconnect and (not state or (state.get("connection") != "disconnected"
                                      and state.get("failure", {}).get("kind") not in RECONNECT)):
            raise ValueError("No company waiting for reconnection")

    def prepare_authorization(self, *, reconnect):
        """Bind this temporary setup server to the current connection."""
        with self.store.locked():
            self.store.prepare()
            state = self.store.load()
            self._check_authorization(state, reconnect)
            self._authorization_generation = (state or {}).get("generation", "")

    def reconnect_url(self, state, redirect_uri):
        with self.store.locked():
            saved = self.store.load()
            self._check_authorization(saved, True)
            api = self.client(saved["client_id"], saved["client_secret"])
        return api.authorization_url(state, redirect_uri)

    def reconnect(self, realm, code, redirect_uri):
        return self._connect(realm, code, redirect_uri, credentials=None)

    def connect(self, client_id, client_secret, realm, code, redirect_uri):
        return self._connect(realm, code, redirect_uri, credentials=(client_id, client_secret))

    def _connect(self, realm, code, redirect_uri, credentials):
        with self.store.locked():
            old = self.store.load()
            self._check_authorization(old, credentials is None)
            if old and old["realm"] != realm:
                raise ValueError("A different company is configured")
            client_id, client_secret = credentials or (old["client_id"], old["client_secret"])
            api = self.client(client_id, client_secret)
            issued = self.clock()
            grant = api.exchange(code, redirect_uri)
            state = {
                "format": self.store.record_format, "realm": realm,
                "connection": "connected", "generation": secrets.token_hex(16),
                "client_id": client_id, "client_secret": client_secret,
                "tokens": token_pair(grant, issued),
                "snapshot": old["snapshot"] if old else None,
            }
            # Verify the company on the selected API host before enrolling.
            profile = api.read(realm, state["tokens"]["access"], "CompanyInfo")
            self.store.save(state)
            if self._authorization_generation is not None:
                self._authorization_generation = state["generation"]
            if self._sync(state, api, profile) == "reconnect":
                # Keep the form available for a retry if Intuit rejected the
                # new credentials partway through the initial report requests.
                raise IntuitError("reauthorize")
            # Reopen the sealed file before reporting that persistence worked.
            return ["Connection saved on this Mac."] + summary(self.store.load())

    def run(self, force=False):
        with self.store.locked():
            state = self.store.load()
            if state is None:
                return "unconfigured"
            if state.get("connection") in ("disconnected", "disconnect_pending"):
                return state["connection"]
            now = self.clock()
            failure = state.get("failure")
            if failure and failure["kind"] in RECONNECT:
                return "reconnect"
            if not force:
                if failure and now < failure["retry_after"]:
                    return "waiting"
                if not failure and state["snapshot"] and state["snapshot"]["cycle"] >= cycle(now):
                    return "current"
            return self._sync(state, self.client(state["client_id"], state["client_secret"]))

    def _renew(self, state, api):
        now = self.clock()
        if now >= state["tokens"]["refresh_until"]:
            raise IntuitError("reauthorize")
        grant = api.refresh(state["tokens"]["refresh"])
        state["tokens"] = token_pair(grant, now)
        # Persist BOTH rotated credentials before any further network operation.
        self.store.save(state)

    def _sync(self, state, api, profile=None):
        started = self.clock()
        data, traces = {}, {}
        stage = "renewal"
        try:
            renewed = state["tokens"]["access_until"] <= started + 120
            if renewed:
                self._renew(state, api)
            for stage in RESOURCES:
                if stage == "CompanyInfo" and profile is not None:
                    data[stage], traces[stage] = profile
                    continue
                try:
                    result = api.read(state["realm"], state["tokens"]["access"], stage)
                except IntuitError as error:
                    if error.kind != "unauthorized" or renewed:
                        raise
                    # Only one refresh per run, even if multiple reads return 401.
                    self._renew(state, api)
                    renewed = True
                    result = api.read(state["realm"], state["tokens"]["access"], stage)
                data[stage], traces[stage] = result
        except IntuitError as error:
            previous = state.get("failure", {})
            attempts = min(previous.get("attempts", 0) + 1, 5)
            state["failure"] = {
                "kind": error.kind, "stage": stage, "trace_id": error.tid,
                "attempts": attempts, "at": self.clock(),
                "retry_after": self.clock() + min(21600, 1800 * 2 ** (attempts - 1)),
            }
            self.store.save(state)
            return "reconnect" if error.kind in RECONNECT else "retry"
        state["snapshot"] = {
            "cycle": cycle(started), "completed": self.clock(),
            "data": data, "trace_ids": traces,
        }
        state.pop("failure", None)
        self.store.save(state)
        return "synced"

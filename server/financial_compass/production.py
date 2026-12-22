"""Production only. The OAuth response is claimed by the originating Mac."""
import http.client
import json
from pathlib import Path
import re
import ssl
import sys

HOST = "personal.homehomehooray.com"
CLAIM = "/api/financial-compass/quickbooks/claim"


def claim(ticket, proof):
    if not all(re.fullmatch(r"[A-Za-z0-9_-]{43}", field) for field in (ticket, proof)):
        raise ValueError("Invalid handoff")
    # Use a fixed HTTPS origin. No browser cookies, redirects or automatic retries.
    payload = json.dumps({"ticket": ticket, "proof": proof}).encode("ascii")
    context = ssl.create_default_context()
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    connection = http.client.HTTPSConnection(HOST, timeout=12, context=context)
    try:
        connection.request("POST", CLAIM, body=payload, headers={
            "Content-Type": "application/json", "Accept": "application/json"})
        with connection.getresponse() as response:
            if response.status != 200 or response.headers.get_content_type() != "application/json":
                raise ValueError("Handoff unavailable")
            data = response.read(2049)
            if len(data) > 2048:
                raise ValueError("Invalid handoff")
            return json.loads(data)
    finally:
        connection.close()


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass.cli import execute
    from financial_compass.storage import ProductionStore

    execute(ProductionStore(), production_claim=claim)

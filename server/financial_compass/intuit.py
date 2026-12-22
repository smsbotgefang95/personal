"""Intuit OAuth and three read-only QuickBooks resources per environment.

The caller serializes token use and saves each new pair before issuing reads.
There are no redirects, retries, or logs at the HTTP layer.
"""

import base64
import http.client
import json
import math
import re
import ssl
from urllib.parse import urlencode, urlsplit


_DISCOVERY = "https://developer.api.intuit.com/.well-known/openid_sandbox_configuration"
_PRODUCTION_DISCOVERY = "https://developer.api.intuit.com/.well-known/openid_configuration"
_PRODUCTION_USERINFO = "https://accounts.platform.intuit.com/v1/openid_connect/userinfo"
_AUTHORIZE = "https://appcenter.intuit.com/connect/oauth2"
_TOKEN = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer"
_REVOKE = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke"
_SANDBOX = "https://sandbox-quickbooks.api.intuit.com/v3/company/"
_PRODUCTION = "https://quickbooks.api.intuit.com/v3/company/"
_CALLBACK = "http://localhost:8765/quickbooks/callback"
PRODUCTION_CALLBACK = "https://personal.homehomehooray.com/api/financial-compass/quickbooks/callback"
_TRACE_ID = re.compile(
    r"1-[0-9a-f]{8}-[0-9a-f]{24}|(?:gw-)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}",
    re.ASCII | re.IGNORECASE,
)


class IntuitError(Exception):
    """Only fixed error codes and recognizable Intuit trace IDs cross the boundary."""

    def __init__(self, kind, tid=""):
        self.kind = kind
        self.tid = tid if _TRACE_ID.fullmatch(tid) else ""
        super().__init__(kind)


def _valid(value, limit):
    return (isinstance(value, str) and 0 < len(value) <= limit
            and value.isascii() and value.isprintable() and " " not in value)


def _finite(value):
    number = float(value)
    if not math.isfinite(number):
        raise ValueError
    return number


def _request(url, authorization="", fields=None):
    """One TLS request to an internal endpoint, without exposing upstream errors."""
    parts = urlsplit(url)
    path = parts.path + ("?" + parts.query if parts.query else "")
    headers = {"Accept": "application/json"}
    if authorization:
        headers["Authorization"] = authorization
    body = None
    if url == _REVOKE:
        body = json.dumps(fields).encode("ascii")
        headers["Content-Type"] = "application/json"
    elif fields is not None:
        body = urlencode(fields).encode("ascii")
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    accounting = url.startswith((_SANDBOX, _PRODUCTION))
    limit = 8 * 1024 * 1024 if accounting else 64 * 1024
    tid = ""
    try:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        context.load_default_certs()
        conn = http.client.HTTPSConnection(parts.hostname, timeout=25, context=context)
        try:
            conn.request("POST" if body else "GET", path, body=body, headers=headers)
            with conn.getresponse() as response:
                status = response.status
                trace = response.getheader("intuit_tid", "")
                if _TRACE_ID.fullmatch(trace):
                    tid = trace
                if status in (408, 429) or 500 <= status < 600:
                    raise IntuitError("transient", tid)
                if status == 401 and accounting:
                    raise IntuitError("unauthorized", tid)
                raw = response.read(limit + 1)
        finally:
            conn.close()
    except (OSError, http.client.HTTPException):
        raise IntuitError("transient", tid) from None

    if len(raw) > limit:
        raise IntuitError("response", tid)
    # Revocation can return an empty 200, including for an already invalid
    # token (RFC 7009 §2.2). A 400 error is never confirmation from Intuit.
    if url == _REVOKE and status == 200 and not raw.strip():
        return {}, tid
    try:
        doc = json.loads(raw, parse_constant=_finite, parse_float=_finite)
    except (ValueError, RecursionError):
        doc = None
    if status != 200:
        if url in (_TOKEN, _REVOKE) and status in (400, 401, 403):
            error = doc.get("error") if isinstance(doc, dict) else None
            if url == _TOKEN and error == "invalid_grant":
                raise IntuitError("reauthorize", tid)
            if status in (401, 403) or error in ("invalid_client", "unauthorized_client"):
                raise IntuitError("credentials", tid)
        raise IntuitError("response", tid)
    if not isinstance(doc, dict) or "Fault" in doc or "error" in doc:
        raise IntuitError("response", tid)
    if url == _REVOKE and doc and doc.get("success") is not True:
        raise IntuitError("response", tid)
    return doc, tid


class _AccountingClient:
    """Shared protocol. The chosen class fixes all environment-specific URLs."""

    _discovery_url: str
    _callback: str
    _accounting_base: str

    def __init__(self, client_id, client_secret):
        if not _valid(client_id, 512) or ":" in client_id or not _valid(client_secret, 512):
            raise IntuitError("credentials")
        self._client_id = client_id
        self._secret = client_secret
        self._endpoints = None

    def _discover(self):
        if self._endpoints is None:
            doc, tid = _request(self._discovery_url)
            # Never send credentials to a changed host or path without review.
            if (doc.get("authorization_endpoint") != _AUTHORIZE
                    or doc.get("token_endpoint") != _TOKEN):
                raise IntuitError("response", tid)
            # Both environments share the OAuth grant URLs. The production
            # document has a distinct userinfo URL, which we never call.
            if (self._discovery_url == _PRODUCTION_DISCOVERY
                    and doc.get("userinfo_endpoint") != _PRODUCTION_USERINFO):
                raise IntuitError("response", tid)
            self._endpoints = doc
        return self._endpoints

    def authorization_url(self, state, redirect_uri):
        if (redirect_uri != self._callback or not isinstance(state, str)
                or not re.fullmatch(r"[A-Za-z0-9_-]{24,256}", state)):
            raise IntuitError("response")
        return self._discover()["authorization_endpoint"] + "?" + urlencode({
            "client_id": self._client_id,
            "response_type": "code",
            "scope": "com.intuit.quickbooks.accounting",
            "redirect_uri": redirect_uri,
            "state": state,
        })

    def exchange(self, code, redirect_uri):
        if redirect_uri != self._callback or not _valid(code, 512):
            raise IntuitError("response")
        return self._grant(grant_type="authorization_code", code=code, redirect_uri=redirect_uri)

    def refresh(self, refresh_token):
        if not _valid(refresh_token, 512):
            raise IntuitError("reauthorize")
        return self._grant(grant_type="refresh_token", refresh_token=refresh_token)

    def _basic(self):
        basic = base64.b64encode((self._client_id + ":" + self._secret).encode("ascii"))
        return "Basic " + basic.decode("ascii")

    def revoke(self, refresh_token):
        """Revoke the grant once. Return its trace ID only on confirmation."""
        if not _valid(refresh_token, 512):
            raise IntuitError("reauthorize")
        endpoint = self._discover().get("revocation_endpoint")
        if endpoint != _REVOKE:
            raise IntuitError("response")
        _, tid = _request(endpoint, self._basic(), {"token": refresh_token})
        return tid

    def _grant(self, **fields):
        endpoint = self._discover()["token_endpoint"]
        doc, tid = _request(endpoint, self._basic(), fields)
        if (not _valid(doc.get("access_token"), 4096)
                or not _valid(doc.get("refresh_token"), 512)
                or not isinstance(doc.get("token_type"), str)
                or doc["token_type"].lower() != "bearer"):
            raise IntuitError("response", tid)
        for key in ("expires_in", "x_refresh_token_expires_in"):
            if type(doc.get(key)) is not int or doc[key] <= 0:
                raise IntuitError("response", tid)
        return doc

    def read(self, realm, access_token, resource):
        if (not isinstance(realm, str) or not re.fullmatch(r"[0-9]{1,32}", realm)
                or resource not in ("CompanyInfo", "ProfitAndLoss", "BalanceSheet")):
            raise IntuitError("response")
        if not _valid(access_token, 4096):
            raise IntuitError("unauthorized")
        path = "companyinfo/" + realm if resource == "CompanyInfo" else "reports/" + resource
        url = self._accounting_base + realm + "/" + path + "?minorversion=75"
        doc, tid = _request(url, "Bearer " + access_token)
        if resource == "CompanyInfo":
            company = doc.get("CompanyInfo")
            if (not isinstance(company, dict) or not isinstance(company.get("CompanyName"), str)
                    or not company["CompanyName"].strip()):
                raise IntuitError("response", tid)
        else:
            header, rows = doc.get("Header"), doc.get("Rows")
            if (not isinstance(header, dict) or header.get("ReportName") != resource
                    or not isinstance(rows, dict) or not isinstance(rows.get("Row", []), list)
                    or not all(isinstance(row, dict) for row in rows.get("Row", []))):
                raise IntuitError("response", tid)
        return doc, tid


class Intuit(_AccountingClient):
    """Sandbox only, with the registered localhost redirect."""

    _discovery_url = _DISCOVERY
    _callback = _CALLBACK
    _accounting_base = _SANDBOX


class ProductionIntuit(_AccountingClient):
    """Production only, with the fixed Personal HTTPS redirect."""

    _discovery_url = _PRODUCTION_DISCOVERY
    _callback = PRODUCTION_CALLBACK
    _accounting_base = _PRODUCTION

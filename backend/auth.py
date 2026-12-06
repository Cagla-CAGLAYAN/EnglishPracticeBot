"""
Optional password gate for the hosted (web) version.

When SITE_PASSWORD is set, every page and API call needs a signed session cookie,
which POST /api/login hands out for the right password. Only the login page and
the files it uses are reachable without it. The desktop app leaves SITE_PASSWORD
empty, so the gate is off there.
"""
import hashlib
import hmac
import time
from typing import Optional

from fastapi import Request
from urllib.parse import urlencode

from fastapi.responses import JSONResponse, RedirectResponse
from starlette.middleware.base import BaseHTTPMiddleware

from .config import settings

COOKIE_NAME = "epb_session"

# Paths reachable without logging in (the login page and what it loads)
PUBLIC_PATHS = {"/login", "/login.html", "/api/login", "/api/health", "/favicon.ico", "/robots.txt"}
PUBLIC_PREFIXES = ("/fonts/", "/login.css", "/login.js", "/paint.css")


def gate_enabled() -> bool:
    return bool(settings.SITE_PASSWORD)


def _secret() -> bytes:
    base = settings.SESSION_SECRET or ("epb:" + settings.SITE_PASSWORD)
    return hashlib.sha256(base.encode("utf-8")).digest()


def make_token(now: Optional[float] = None) -> str:
    expires = int((now or time.time()) + settings.SESSION_DAYS * 86400)
    payload = str(expires)
    sig = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def token_valid(token: str) -> bool:
    try:
        payload, sig = token.split(".", 1)
        expires = int(payload)
    except (ValueError, AttributeError):
        return False
    good = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, good) and expires > time.time()


def password_ok(candidate: str) -> bool:
    a = hashlib.sha256(candidate.encode("utf-8")).digest()
    b = hashlib.sha256(settings.SITE_PASSWORD.encode("utf-8")).digest()
    return hmac.compare_digest(a, b)


def is_public(path: str) -> bool:
    return path in PUBLIC_PATHS or path.startswith(PUBLIC_PREFIXES)


class PasswordGate(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if not gate_enabled() or is_public(request.url.path):
            return await call_next(request)
        if token_valid(request.cookies.get(COOKIE_NAME, "")):
            response = await call_next(request)
            # pages behind the gate must not be kept by the browser, or after logging out
            # the app would still open from the cache until its first API call fails
            response.headers.setdefault("Cache-Control", "private, no-cache")
            return response
        if request.url.path.startswith("/api/"):
            return JSONResponse({"detail": "Please log in again."}, status_code=401)
        path = request.url.path
        target = "/login" if path in ("/", "/index.html") else "/login?" + urlencode({"next": path})
        return RedirectResponse(target, status_code=303)

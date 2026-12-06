"""
Updates for the desktop app, from the project's GitHub releases.

check()             asks GitHub for the latest release and compares its tag (v2.2.0) with
                    this app's version. Never raises: any problem means "no update".
download_and_run()  downloads the release's installer to %LOCALAPPDATA%\\EnglishPractice\\updates,
                    starts it and closes the app, so the installer can replace its files.
                    The installer upgrades the existing install in place (same AppId).
"""
import hashlib
import logging
import os
import re
import subprocess
import threading
import time
from pathlib import Path
from typing import Callable, Optional, Tuple
from urllib.parse import urljoin, urlsplit

import httpx

from .version import __version__

logger = logging.getLogger(__name__)

REPO = "Cagla-CAGLAYAN/EnglishPracticeBot"
LATEST_URL = f"https://api.github.com/repos/{REPO}/releases/latest"
ASSET_NAME = "EnglishPractice-Setup.exe"
USER_AGENT = "EnglishPractice-Desktop"
# GitHub serves release files from github.com and redirects to one of its file hosts
ALLOWED_HOSTS = {"github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"}
UPDATES_DIR = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "EnglishPractice" / "updates"

CACHE_SECONDS = 6 * 3600
FAILED_CACHE_SECONDS = 5 * 60   # a failed check (offline) is tried again sooner
FORCE_MIN_SECONDS = 60          # "Check for updates" can't ask GitHub more than once a minute
NOTES_LIMIT = 2000
EXIT_DELAY = 1.5                # lets the HTTP answer reach the page before the app closes

DETACHED_PROCESS = getattr(subprocess, "DETACHED_PROCESS", 0x00000008)
CREATE_NEW_PROCESS_GROUP = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0x00000200)


class UpdateFailed(RuntimeError):
    """Downloading or starting the installer failed; the message is shown to the learner."""


def parse_version(text: str) -> Optional[Tuple[int, int, int]]:
    """'v2.10.1' -> (2, 10, 1). Pre-release or malformed tags give None."""
    m = re.fullmatch(r"v?(\d+)(?:\.(\d+))?(?:\.(\d+))?", (text or "").strip())
    if not m:
        return None
    return tuple(int(part or 0) for part in m.groups())


def _fetch_release() -> dict:
    """The latest published release, as GitHub's API describes it."""
    response = httpx.get(
        LATEST_URL,
        headers={"Accept": "application/vnd.github+json", "User-Agent": USER_AGENT},
        timeout=8,
        follow_redirects=True,
    )
    response.raise_for_status()
    return response.json()


def _url_allowed(url: str) -> bool:
    parts = urlsplit(url or "")
    return parts.scheme == "https" and (parts.hostname or "").lower() in ALLOWED_HOSTS


def _result(latest: str = "", available: bool = False, notes: str = "", url: str = "",
            size: int = 0, sha256: str = "", error: str = "") -> dict:
    return {
        "current": __version__, "latest": latest, "available": available, "notes": notes,
        "url": url, "size": size, "sha256": sha256, "error": error,
    }


def _check_now() -> dict:
    try:
        release = _fetch_release()
        tag = str(release.get("tag_name") or "")
        latest = parse_version(tag)
        current = parse_version(__version__)
        if latest is None or current is None:
            logger.warning("Update check: can't read the release tag %r", tag)
            return _result(error="The latest release has no version number.")
        latest_text = ".".join(map(str, latest))
        notes = str(release.get("body") or "").strip()
        if len(notes) > NOTES_LIMIT:
            notes = notes[:NOTES_LIMIT].rstrip() + "…"
        if latest <= current:
            return _result(latest=latest_text, notes=notes)

        asset = next((a for a in release.get("assets") or [] if a.get("name") == ASSET_NAME), None)
        url = str((asset or {}).get("browser_download_url") or "")
        size = int((asset or {}).get("size") or 0)
        if not asset or size <= 0 or not _url_allowed(url):
            # the release is there but its installer isn't uploaded (yet)
            logger.info("Update check: %s has no usable %s", tag, ASSET_NAME)
            return _result(latest=latest_text, notes=notes)
        digest = str(asset.get("digest") or "")
        sha256 = digest[7:].lower() if digest.startswith("sha256:") else ""
        return _result(latest=latest_text, available=True, notes=notes, url=url, size=size, sha256=sha256)
    except Exception as exc:  # noqa: BLE001 - an update check must never break the app
        logger.info("Update check failed: %s", exc)
        return _result(error="Couldn't reach GitHub to check for updates.")


_cache = {"at": 0.0, "result": None}
_cache_lock = threading.Lock()


def check(force: bool = False) -> dict:
    """What the latest release is and whether it is newer. Cached for 6 hours."""
    with _cache_lock:
        cached, age = _cache["result"], time.monotonic() - _cache["at"]
        if cached is not None:
            fresh_for = FAILED_CACHE_SECONDS if cached["error"] else CACHE_SECONDS
            if age < (FORCE_MIN_SECONDS if force else fresh_for):
                return dict(cached)
    result = _check_now()
    with _cache_lock:
        _cache.update(at=time.monotonic(), result=result)
    if not result["error"]:
        remove_old_installers()
    return dict(result)


def remove_old_installers() -> None:
    """Delete installers of this version or older, left from an earlier update."""
    current = parse_version(__version__)
    try:
        for path in UPDATES_DIR.glob("EnglishPractice-Setup-*"):
            version = parse_version(path.name[len("EnglishPractice-Setup-"):].split(".exe")[0])
            if version is not None and current is not None and version <= current:
                path.unlink()
    except OSError as exc:
        logger.info("Couldn't tidy %s: %s", UPDATES_DIR, exc)


def _download(url: str, target: Path, size: int, sha256: str) -> None:
    """Stream url to target, following GitHub's redirects to its own hosts only."""
    digest = hashlib.sha256()
    received = 0
    timeout = httpx.Timeout(60, connect=15)
    with httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=timeout, follow_redirects=False) as client:
        for _ in range(6):
            if not _url_allowed(url):
                raise UpdateFailed("The update link points somewhere unexpected, so it wasn't downloaded.")
            with client.stream("GET", url) as response:
                if response.is_redirect:
                    url = urljoin(url, response.headers.get("location", ""))
                    continue
                response.raise_for_status()
                with open(target, "wb") as out:
                    for chunk in response.iter_bytes(1 << 16):
                        received += len(chunk)
                        if received > size:
                            raise UpdateFailed("The download was larger than expected. Try again later.")
                        digest.update(chunk)
                        out.write(chunk)
            break
        else:
            raise UpdateFailed("Couldn't download the update. Try again later.")
    if received != size:
        raise UpdateFailed("The download was cut off. Try again.")
    if sha256 and digest.hexdigest() != sha256:
        raise UpdateFailed("The download was damaged. Try again.")


def _file_ok(path: Path, size: int, sha256: str) -> bool:
    if not path.is_file() or path.stat().st_size != size:
        return False
    if not sha256:
        return True
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest() == sha256


def _start_installer(path: Path) -> None:
    subprocess.Popen(  # noqa: S603 - our own downloaded installer
        [str(path), "/SP-"], close_fds=True, creationflags=DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP,
    )


def _exit_app() -> None:
    os._exit(0)  # same as closing the window (see desktop/launcher.py)


# Replaced in tests so they don't end the test process
exit_app: Callable[[], None] = _exit_app

_install_lock = threading.Lock()


def download_and_run(version: str = "") -> None:
    """
    Download the newer installer, start it and close the app shortly after.
    version: the version the page offered; refused when it is no longer the latest.
    """
    if not _install_lock.acquire(blocking=False):
        raise UpdateFailed("The update is already downloading.")
    try:
        info = check()
        if not info["available"]:
            raise UpdateFailed(info["error"] or "There is no newer version to install.")
        if version and version != info["latest"]:
            raise UpdateFailed(f"Version {info['latest']} is the latest now. Check for updates again.")

        UPDATES_DIR.mkdir(parents=True, exist_ok=True)
        target = UPDATES_DIR / f"EnglishPractice-Setup-{info['latest']}.exe"
        if not _file_ok(target, info["size"], info["sha256"]):  # else: kept from an earlier try
            part = target.with_name(target.name + ".part")
            try:
                _download(info["url"], part, info["size"], info["sha256"])
            except Exception as exc:  # noqa: BLE001
                part.unlink(missing_ok=True)
                if isinstance(exc, UpdateFailed):
                    raise
                logger.warning("Update download failed: %s", exc)
                raise UpdateFailed("Couldn't download the update. Check the internet connection and try again.") from exc
            os.replace(part, target)

        try:
            _start_installer(target)
        except OSError as exc:
            logger.warning("Couldn't start %s: %s", target, exc)
            raise UpdateFailed("The update was downloaded but couldn't start. Try again.") from exc
        logger.info("Started the installer for %s; closing the app", info["latest"])
        threading.Timer(EXIT_DELAY, lambda: exit_app()).start()
    finally:
        _install_lock.release()

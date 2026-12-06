"""
English Practice for Windows: runs the same FastAPI app as the website on this computer
and shows it in a window (WebView2, which ships with Windows 10 and 11).

Everything the app writes lives in %LOCALAPPDATA%\\EnglishPractice:
    .env        the Groq key, pasted in Settings on first start
    models\\     Kokoro / Supertonic voices, downloaded the first time one is chosen
    webview\\    the window's saved data (lesson progress, settings)
    app.log     what the server did, for when something goes wrong

Run from source:  python desktop/launcher.py
Build the exe:    see desktop/README.md
"""
import ctypes
import json
import logging
import os
import sys
import threading
import time
import urllib.request
from pathlib import Path

APP_NAME = "English Practice"
# Fixed, because the window keeps lesson progress per address: a new port would start
# the learner from zero. Chosen from the unassigned range to avoid other local servers.
PORT = 47615
ORIGIN = f"http://127.0.0.1:{PORT}"
DATA_DIR = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "EnglishPractice"
FROZEN = getattr(sys, "frozen", False)

if not FROZEN:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def message_box(text: str) -> None:
    ctypes.windll.user32.MessageBoxW(None, text, APP_NAME, 0x40)  # MB_ICONINFORMATION


def prepare_environment() -> None:
    """Point the backend at the user's data folder. Must run before backend is imported."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    env_file = DATA_DIR / ".env"
    if not env_file.exists():
        env_file.write_text("AI_PROVIDER=groq\nGROQ_API_KEY=\n", encoding="utf-8")
    models = DATA_DIR / "models"
    os.environ.update({
        "EPB_ENV_FILE": str(env_file),
        "DESKTOP": "true",
        "SITE_PASSWORD": "",  # the password gate is for the website only
        "ALLOWED_ORIGINS": ORIGIN,
        "KOKORO_MODEL_PATH": str(models / "kokoro" / "kokoro-v1.0.onnx"),
        "KOKORO_VOICES_PATH": str(models / "kokoro" / "voices-v1.0.bin"),
        "SUPERTONIC_MODEL_DIR": str(models / "supertonic-3"),
    })


def setup_logging() -> None:
    log_file = DATA_DIR / "app.log"
    if log_file.exists() and log_file.stat().st_size > 2_000_000:
        log_file.replace(log_file.with_suffix(".old.log"))
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        handlers=[logging.FileHandler(log_file, encoding="utf-8")],
    )
    if sys.stdout is None or sys.stderr is None:
        # a windowed exe has no console; libraries that print would otherwise crash
        stream = open(log_file, "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stdout or stream
        sys.stderr = sys.stderr or stream


def server_answering() -> bool:
    """True when our own app already answers on PORT (a second start of the exe)."""
    try:
        with urllib.request.urlopen(f"{ORIGIN}/api/health", timeout=1) as response:
            return json.load(response).get("status") == "ok"
    except Exception:  # noqa: BLE001
        return False


def port_free() -> bool:
    import socket

    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", PORT)) != 0


def start_server():
    import uvicorn

    from backend.main import app

    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=PORT, log_config=None, access_log=False))
    threading.Thread(target=server.run, name="server", daemon=True).start()
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        if server.started:
            return server
        if not server.should_exit and not any(t.name == "server" and t.is_alive() for t in threading.enumerate()):
            break
        time.sleep(0.05)
    raise RuntimeError("The app's server did not start. See app.log in " + str(DATA_DIR))


def allow_microphone() -> None:
    """
    Answer WebView2's microphone question for our own page, so the learner isn't asked
    on every start. Requests from any other address get the normal prompt.
    """
    from webview.platforms import edgechromium
    from Microsoft.Web.WebView2.Core import CoreWebView2PermissionKind, CoreWebView2PermissionState

    def on_permission(_sender, args):
        if args.PermissionKind == CoreWebView2PermissionKind.Microphone and str(args.Uri).startswith(ORIGIN + "/"):
            args.State = CoreWebView2PermissionState.Allow

    original = edgechromium.EdgeChrome.on_webview_ready

    def on_webview_ready(self, sender, args):
        original(self, sender, args)
        if args.IsSuccess:
            sender.CoreWebView2.PermissionRequested += on_permission

    edgechromium.EdgeChrome.on_webview_ready = on_webview_ready


def main() -> None:
    prepare_environment()
    setup_logging()
    log = logging.getLogger("desktop")

    if server_answering():
        message_box(f"{APP_NAME} is already open.")
        return
    if not port_free():
        message_box(f"Another program is using port {PORT}, which {APP_NAME} needs. Close it and try again.")
        return

    try:
        server = start_server()
    except Exception as exc:  # noqa: BLE001
        log.exception("Server failed to start")
        message_box(f"{APP_NAME} couldn't start.\n\n{exc}")
        return
    log.info("Server ready on %s, data in %s", ORIGIN, DATA_DIR)

    import webview

    # taskbar groups the window under the app's own name and icon
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("EnglishPractice.Desktop")
    allow_microphone()
    if os.getenv("EPB_DEBUG_PORT"):
        # for testing: lets a browser driver (CDP) attach to the window
        webview.settings["REMOTE_DEBUGGING_PORT"] = int(os.environ["EPB_DEBUG_PORT"])
    webview.create_window(
        APP_NAME, ORIGIN + "/", width=1280, height=860, min_size=(400, 640), background_color="#CFE2D6",
    )
    webview.start(gui="edgechromium", private_mode=False, storage_path=str(DATA_DIR / "webview"))

    server.should_exit = True
    log.info("Window closed")
    os._exit(0)  # don't wait for voice-model threads


if __name__ == "__main__":
    main()

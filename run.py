"""Start the English Practice Bot: python run.py  (opens the browser automatically)"""
import os
import threading
import webbrowser

import uvicorn

from backend.config import settings

if __name__ == "__main__":
    url = f"http://localhost:{settings.APP_PORT}"
    print(f"English Practice Bot -> {url}")
    if os.getenv("NO_BROWSER") is None:
        threading.Timer(1.5, webbrowser.open, args=[url]).start()
    uvicorn.run("backend.main:app", host=settings.APP_HOST, port=settings.APP_PORT, reload=False)

"""Start the English Practice Bot: python run.py  ->  open http://localhost:8000"""
import uvicorn

from backend.config import settings

if __name__ == "__main__":
    print(f"English Practice Bot -> http://localhost:{settings.APP_PORT}")
    uvicorn.run("backend.main:app", host=settings.APP_HOST, port=settings.APP_PORT, reload=False)

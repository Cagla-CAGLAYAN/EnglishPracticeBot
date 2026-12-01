@echo off
REM One-click start for Windows: creates the virtual environment on first run.
cd /d "%~dp0"
if not exist .venv (
    echo Creating virtual environment...
    python -m venv .venv
    .venv\Scripts\python -m pip install -r requirements.txt
)
if not exist .env (
    copy .env.example .env >nul
    echo Created .env - open it and set GROQ_API_KEY or AI_PROVIDER=ollama, then run start.bat again.
    pause
    exit /b
)
start "" http://localhost:8000
.venv\Scripts\python run.py

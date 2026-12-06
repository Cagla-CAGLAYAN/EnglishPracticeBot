#!/usr/bin/env bash
# Start script for macOS / Linux: creates the virtual environment on first run.
set -e
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install -r requirements-voices.txt
fi
if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env - set GROQ_API_KEY or AI_PROVIDER=ollama, then run ./start.sh again."
  exit 0
fi
.venv/bin/python run.py

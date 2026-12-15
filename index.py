"""Vercel FastAPI framework entry point from the repository root."""

from backend.app.main import create_app

app = create_app()

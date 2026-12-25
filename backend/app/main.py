"""App factory and routes."""

from fastapi import FastAPI


def create_app() -> FastAPI:
    """Build the FastAPI app. Run with uvicorn on 127.0.0.1:8765 only."""
    app = FastAPI(title="Geo Tracker")

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app

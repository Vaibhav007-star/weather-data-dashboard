"""FastAPI server for Weather Data Dashboard."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from analytics.weather_client import PRESET_CITIES, fetch_weather

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(title="Weather Data Dashboard", version="1.0.0")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/cities")
def api_cities():
    return {"cities": list(PRESET_CITIES.keys())}


@app.get("/api/weather")
def api_weather(city: str = Query(default="New Delhi", min_length=1)):
    return fetch_weather(city=city)


@app.get("/api/compare")
def api_compare(
    city1: str = Query(default="New Delhi", min_length=1),
    city2: str = Query(default="Tokyo", min_length=1),
):
    return {"primary": fetch_weather(city=city1), "secondary": fetch_weather(city=city2)}


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(str(STATIC_DIR / "index.html"))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=False)

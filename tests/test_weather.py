"""Unit and API tests for Weather Data Dashboard."""

from __future__ import annotations

from fastapi.testclient import TestClient

from analytics.weather_client import _fallback_weather, fetch_weather
from app import app


def test_fallback_weather_structure():
    data = _fallback_weather("Testopolis", 10.0, 20.0, "Testland")
    assert data["city"] == "Testopolis"
    assert len(data["hourly"]) == 24
    assert len(data["daily"]) == 7
    assert data["current"]["mode"] in {"clear", "cloudy", "rain"}


def test_fetch_weather_and_fastapi():
    w = fetch_weather("New Delhi")
    assert w["city"] == "New Delhi"
    assert len(w["hourly"]) == 24
    assert len(w["daily"]) == 7

    client = TestClient(app)
    assert client.get("/").status_code == 200
    assert client.get("/api/health").json() == {"status": "ok"}
    assert len(client.get("/api/cities").json()["cities"]) == 8
    res = client.get("/api/weather?city=Tokyo")
    assert res.status_code == 200
    assert res.json()["city"] == "Tokyo"
    assert "pressure_hpa" in res.json()["current"]

    cmp_res = client.get("/api/compare?city1=New%20Delhi&city2=London")
    assert cmp_res.status_code == 200
    assert cmp_res.json()["primary"]["city"] == "New Delhi"
    assert cmp_res.json()["secondary"]["city"] == "London"

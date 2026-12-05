"""Live Open-Meteo weather API client with deterministic offline fallback."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any
import httpx
import math

PRESET_CITIES = {
    "New Delhi": (28.6139, 77.2090, "India"),
    "Mumbai": (19.0760, 72.8777, "India"),
    "London": (51.5072, -0.1276, "United Kingdom"),
    "Tokyo": (35.6762, 139.6503, "Japan"),
    "New York": (40.7128, -74.0060, "United States"),
    "Sydney": (-33.8688, 151.2093, "Australia"),
    "Paris": (48.8566, 2.3522, "France"),
    "Dubai": (25.2048, 55.2708, "UAE"),
}


def _wmo_to_condition(code: int) -> tuple[str, str]:
    """Map WMO weather code to (label, mode: clear|cloudy|rain)."""
    if code in (0, 1):
        return "Clear Sky", "clear"
    if code in (2, 3, 45, 48):
        return "Partly Cloudy", "cloudy"
    return "Rain / Showers", "rain"


def _fallback_weather(city: str, lat: float, lon: float, country: str) -> dict[str, Any]:
    seed_val = sum(ord(ch) for ch in city)
    base_temp = 16.0 + (seed_val % 18)
    mode = ["clear", "cloudy", "rain"][seed_val % 3]
    cond = {"clear": "Clear Sky", "cloudy": "Partly Cloudy", "rain": "Rain / Showers"}[mode]

    now = datetime.now().replace(minute=0, second=0, microsecond=0)
    hourly = []
    for h in range(24):
        dt = now + timedelta(hours=h)
        temp = round(base_temp + 4.5 * math.sin((h - 6) * math.pi / 12), 1)
        precip = round(2.2 if mode == "rain" else (0.3 if mode == "cloudy" else 0.0), 1)
        hourly.append({"time": dt.strftime("%H:%M"), "temp_c": temp, "precip_mm": precip})

    daily = []
    for d in range(7):
        dt = now + timedelta(days=d)
        daily.append(
            {
                "date": dt.strftime("%a %d"),
                "temp_max": round(base_temp + 5.0 + (d % 3), 1),
                "temp_min": round(base_temp - 3.5 + (d % 2), 1),
                "precip_prob": 70 if mode == "rain" else (30 if mode == "cloudy" else 5),
                "condition": cond,
                "mode": mode,
            }
        )

    return {
        "city": city,
        "country": country,
        "lat": lat,
        "lon": lon,
        "source": "offline_fallback",
        "current": {
            "temp_c": round(base_temp + 2.0, 1),
            "feels_like_c": round(base_temp + 1.5, 1),
            "humidity_pct": 68 if mode == "rain" else 48,
            "wind_kmh": 14.5,
            "wind_dir_deg": (seed_val * 17) % 360,
            "pressure_hpa": 1009 + (seed_val % 12),
            "cloud_cover_pct": 85 if mode == "rain" else (55 if mode == "cloudy" else 10),
            "uv_index": 2.0 if mode == "rain" else (4.5 if mode == "cloudy" else 7.2),
            "sunrise": "06:24",
            "sunset": "18:12",
            "condition": cond,
            "mode": mode,
        },
        "hourly": hourly,
        "daily": daily,
    }


def _resolve_city(city: str) -> tuple[str, float, float, str]:
    for name, (lat, lon, country) in PRESET_CITIES.items():
        if name.lower() == city.strip().lower():
            return name, lat, lon, country

    try:
        r = httpx.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": city, "count": 1, "language": "en", "format": "json"},
            timeout=5.0,
        )
        r.raise_for_status()
        results = r.json().get("results") or []
        if results:
            hit = results[0]
            return hit["name"], float(hit["latitude"]), float(hit["longitude"]), hit.get("country", "")
    except Exception:
        pass

    return city, 28.6139, 77.2090, "Global"


def fetch_weather(city: str = "New Delhi") -> dict[str, Any]:
    """Fetch live weather from Open-Meteo or return deterministic fallback."""
    resolved_name, lat, lon, country = _resolve_city(city)
    try:
        resp = httpx.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,cloud_cover",
                "hourly": "temperature_2m,precipitation",
                "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset",
                "forecast_days": 7,
                "timezone": "auto",
            },
            timeout=6.0,
        )
        resp.raise_for_status()
        data = resp.json()

        curr = data["current"]
        cond, mode = _wmo_to_condition(int(curr.get("weather_code", 0)))

        h_times = data["hourly"]["time"][:24]
        h_temps = data["hourly"]["temperature_2m"][:24]
        h_prec = data["hourly"]["precipitation"][:24]
        hourly = [
            {"time": t[-5:], "temp_c": round(float(tmp), 1), "precip_mm": round(float(pr), 1)}
            for t, tmp, pr in zip(h_times, h_temps, h_prec)
        ]

        d_dates = data["daily"]["time"][:7]
        d_codes = data["daily"]["weather_code"][:7]
        d_max = data["daily"]["temperature_2m_max"][:7]
        d_min = data["daily"]["temperature_2m_min"][:7]
        d_prob = data["daily"]["precipitation_probability_max"][:7]
        daily = []
        for dt_str, wc, tmax, tmin, prob in zip(d_dates, d_codes, d_max, d_min, d_prob):
            dc, dm = _wmo_to_condition(int(wc))
            label = datetime.strptime(dt_str, "%Y-%m-%d").strftime("%a %d")
            daily.append(
                {
                    "date": label,
                    "temp_max": round(float(tmax), 1),
                    "temp_min": round(float(tmin), 1),
                    "precip_prob": int(prob or 0),
                    "condition": dc,
                    "mode": dm,
                }
            )

        d_sunrise = data["daily"].get("sunrise", [""])[0]
        d_sunset = data["daily"].get("sunset", [""])[0]
        d_uv = data["daily"].get("uv_index_max", [0])[0]

        return {
            "city": resolved_name,
            "country": country,
            "lat": lat,
            "lon": lon,
            "source": "open_meteo_live",
            "current": {
                "temp_c": round(float(curr["temperature_2m"]), 1),
                "feels_like_c": round(float(curr["apparent_temperature"]), 1),
                "humidity_pct": int(curr["relative_humidity_2m"]),
                "wind_kmh": round(float(curr["wind_speed_10m"]), 1),
                "wind_dir_deg": int(curr.get("wind_direction_10m", 0) or 0),
                "pressure_hpa": round(float(curr.get("surface_pressure", 1013.0) or 1013.0), 1),
                "cloud_cover_pct": int(curr.get("cloud_cover", 0) or 0),
                "uv_index": round(float(d_uv or 0.0), 1),
                "sunrise": d_sunrise[-5:] if d_sunrise else "06:15",
                "sunset": d_sunset[-5:] if d_sunset else "18:15",
                "condition": cond,
                "mode": mode,
            },
            "hourly": hourly,
            "daily": daily,
        }
    except Exception:
        return _fallback_weather(resolved_name, lat, lon, country)

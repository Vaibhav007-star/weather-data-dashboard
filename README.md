# Weather Data Dashboard — Live Open-Meteo API & 3D Atmospheric Sky Dome

An interactive **Python + Open-Meteo REST API + FastAPI + Three.js + Chart.js** weather intelligence dashboard.

## Features
- **Live Open-Meteo API Integration**: Fetches real-time current conditions, 24-hour hourly temperature & precipitation curves, and 7-day forecasts for 8+ global cities (plus custom city search via Open-Meteo Geocoding API), with automatic offline fallback.
- **3D Atmospheric Sky Dome (Three.js)**: Dynamic 3D sky scene that reacts to live weather conditions (solar glow & rays for Clear, drifting 3D clouds for Cloudy, animated rain particles for Rain).
- **Atmospheric Sky-Glass UI**: Quick-switch city chips, 7-day forecast strip, and Chart.js hourly temperature/precipitation trends.

## Quick Start
```bash
pip install -r requirements.txt
python app.py
```
Open `http://127.0.0.1:8000` in your browser.

## Run Tests
```bash
pytest -v
```

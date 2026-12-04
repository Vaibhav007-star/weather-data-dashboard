import { AtmosphericSky3D } from "/static/sky3d.js";

const qs = (id) => document.getElementById(id);
let sky = null;
let hourlyChart = null;
let activeCity = "New Delhi";

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch weather");
  return res.json();
}

async function loadCities() {
  const d = await fetchJSON("/api/cities");
  qs("cityChips").innerHTML = d.cities
    .map((c) => `<button class="city-chip ${c === activeCity ? "active" : ""}" data-city="${c}">${c}</button>`)
    .join("");

  document.querySelectorAll(".city-chip").forEach((btn) => {
    btn.addEventListener("click", () => loadWeather(btn.dataset.city));
  });
}

async function loadWeather(city) {
  activeCity = city;
  document.querySelectorAll(".city-chip").forEach((b) => b.classList.toggle("active", b.dataset.city === city));

  const d = await fetchJSON(`/api/weather?city=${encodeURIComponent(city)}`);
  qs("sourcePill").textContent = d.source === "open_meteo_live" ? "LIVE OPEN-METEO API" : "OFFLINE FALLBACK";
  qs("cityName").textContent = `${d.city}, ${d.country}`;
  qs("cityCoords").textContent = `Lat ${d.lat.toFixed(2)} · Lon ${d.lon.toFixed(2)}`;
  qs("condLabel").textContent = d.current.condition;
  qs("currTemp").textContent = `${d.current.temp_c}°C`;
  qs("feelsLike").textContent = `${d.current.feels_like_c}°C`;
  qs("currHumidity").textContent = `${d.current.humidity_pct}%`;
  qs("currWind").textContent = `${d.current.wind_kmh} km/h`;

  const maxRain = Math.max(0, ...d.hourly.map((h) => h.precip_mm));
  qs("currRain").textContent = `${maxRain} mm`;

  sky?.setCondition(d.current.mode);

  qs("dailyStrip").innerHTML = d.daily
    .map(
      (day) => `<div class="day-card">
        <strong>${day.date}</strong>
        <div class="temps">${day.temp_max}° / ${day.temp_min}°</div>
        <small>${day.condition} · ${day.precip_prob}% rain</small>
      </div>`
    )
    .join("");

  if (hourlyChart) hourlyChart.destroy();
  hourlyChart = new Chart(qs("hourlyChart").getContext("2d"), {
    type: "line",
    data: {
      labels: d.hourly.map((h) => h.time),
      datasets: [
        { label: "Temp (°C)", data: d.hourly.map((h) => h.temp_c), borderColor: "#fbbf24", backgroundColor: "rgba(251, 191, 36, 0.16)", fill: true, tension: 0.35, yAxisID: "y" },
        { label: "Precip (mm)", data: d.hourly.map((h) => h.precip_mm), type: "bar", backgroundColor: "rgba(56, 189, 248, 0.7)", borderRadius: 4, yAxisID: "y1" },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: "#e2e8f0" } } },
      scales: {
        x: { ticks: { color: "#b6c8dc", maxTicksLimit: 12 }, grid: { color: "rgba(255,255,255,0.06)" } },
        y: { position: "left", ticks: { color: "#fbbf24" }, grid: { color: "rgba(255,255,255,0.06)" } },
        y1: { position: "right", ticks: { color: "#38bdf8" }, grid: { drawOnChartArea: false } },
      },
    },
  });
}

qs("citySearchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const val = qs("cityInput").value.trim();
  if (val) loadWeather(val);
});

async function init() {
  sky = new AtmosphericSky3D(qs("sky3dCanvas"));
  await loadCities();
  await loadWeather(activeCity);
}

init();

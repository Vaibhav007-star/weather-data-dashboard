import { AtmosphericSky3D } from "/static/sky3d.js";

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const qs = (id) => document.getElementById(id);

let sky = null;
let hourlyChart = null;
let activeCity = "New Delhi";
let compareCity = "";
let unit = "C";
let lastWeatherData = null;
let compareWeatherData = null;

function fmtTemp(cVal) {
  const num = Number(cVal);
  return unit === "F" ? Number(((num * 9) / 5 + 32).toFixed(1)) : Number(num.toFixed(1));
}

function unitSuffix() {
  return unit === "F" ? "°F" : "°C";
}

function degToCompass(deg) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((deg % 360) / 45)) % 8];
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch weather");
  return res.json();
}

function renderCityChips(cities) {
  const container = qs("cityChips");
  const compareSel = qs("compareCitySelect");
  container.replaceChildren();

  cities.forEach((c) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `city-chip ${c === activeCity ? "active" : ""}`;
    btn.dataset.city = c;
    btn.textContent = c;
    btn.addEventListener("click", () => loadWeather(c));
    container.appendChild(btn);

    const opt = document.createElement("option");
    opt.value = c;
    opt.textContent = `Compare with ${c}`;
    compareSel.appendChild(opt);
  });
}

async function loadCities() {
  const d = await fetchJSON("/api/cities");
  renderCityChips(d.cities);
}

function renderDailyStrip(daily) {
  const strip = qs("dailyStrip");
  strip.replaceChildren();
  daily.forEach((day, idx) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = `day-card ${idx === 0 ? "is-selected" : ""}`;
    card.setAttribute("aria-label", `Preview ${day.date} ${day.condition} in 3D sky`);

    const strong = document.createElement("strong");
    strong.textContent = day.date;

    const temps = document.createElement("div");
    temps.className = "temps";
    temps.textContent = `${fmtTemp(day.temp_max)}° / ${fmtTemp(day.temp_min)}°`;

    const small = document.createElement("small");
    small.textContent = `${day.condition} · ${day.precip_prob}% rain`;

    card.append(strong, temps, small);
    card.addEventListener("click", () => {
      document.querySelectorAll(".day-card").forEach((el) => el.classList.remove("is-selected"));
      card.classList.add("is-selected");
      qs("skyModeBadge").textContent = `${day.date.toUpperCase()} · ${day.mode.toUpperCase()}`;
      sky?.setCondition(day.mode, lastWeatherData?.current?.wind_kmh || 12);
    });
    strip.appendChild(card);
  });
}

function renderAllViews() {
  const d = lastWeatherData;
  if (!d) return;

  qs("sourcePill").textContent = d.source === "open_meteo_live" ? "LIVE OPEN-METEO API" : "OFFLINE FALLBACK";
  qs("cityName").textContent = `${d.city}, ${d.country}`;
  qs("cityCoords").textContent = `Lat ${d.lat.toFixed(2)} · Lon ${d.lon.toFixed(2)}`;
  qs("condLabel").textContent = d.current.condition;
  qs("currTemp").textContent = `${fmtTemp(d.current.temp_c)}${unitSuffix()}`;
  qs("feelsLike").textContent = `${fmtTemp(d.current.feels_like_c)}${unitSuffix()}`;
  qs("currHumidity").textContent = `${d.current.humidity_pct}%`;
  qs("currWind").textContent = `${d.current.wind_kmh} km/h ${degToCompass(d.current.wind_dir_deg || 0)}`;
  qs("currPressure").textContent = `${d.current.pressure_hpa ?? 1013} hPa`;
  qs("currUvCloud").textContent = `UV ${d.current.uv_index ?? 0} · ${d.current.cloud_cover_pct ?? 0}%`;
  qs("currSun").textContent = `${d.current.sunrise || "06:15"} / ${d.current.sunset || "18:15"}`;

  const maxRain = Math.max(0, ...d.hourly.map((h) => h.precip_mm));
  qs("currRain").textContent = `${maxRain} mm`;
  qs("skyModeBadge").textContent = String(d.current.mode || "clear").toUpperCase();

  sky?.setCondition(d.current.mode, d.current.wind_kmh);
  renderDailyStrip(d.daily);

  const cmpEl = qs("compareSummary");
  if (compareWeatherData) {
    const c2 = compareWeatherData;
    const diff = (fmtTemp(d.current.temp_c) - fmtTemp(c2.current.temp_c)).toFixed(1);
    const sign = Number(diff) > 0 ? "+" : "";
    cmpEl.textContent = `${d.city} (${fmtTemp(d.current.temp_c)}${unitSuffix()}, ${d.current.humidity_pct}% RH) vs ${c2.city} (${fmtTemp(c2.current.temp_c)}${unitSuffix()}, ${c2.current.humidity_pct}% RH) · Δ ${sign}${diff}${unitSuffix()}`;
    cmpEl.classList.remove("hidden");
  } else {
    cmpEl.classList.add("hidden");
  }

  const datasets = [
    {
      label: `${d.city} (${unitSuffix()})`,
      data: d.hourly.map((h) => fmtTemp(h.temp_c)),
      borderColor: "#fbbf24",
      backgroundColor: "rgba(251, 191, 36, 0.16)",
      fill: true,
      tension: 0.35,
      yAxisID: "y",
    },
    {
      label: "Precip (mm)",
      data: d.hourly.map((h) => h.precip_mm),
      type: "bar",
      backgroundColor: "rgba(56, 189, 248, 0.65)",
      borderRadius: 4,
      yAxisID: "y1",
    },
  ];

  if (compareWeatherData) {
    datasets.splice(1, 0, {
      label: `${compareWeatherData.city} (${unitSuffix()})`,
      data: compareWeatherData.hourly.map((h) => fmtTemp(h.temp_c)),
      borderColor: "#2dd4bf",
      backgroundColor: "transparent",
      borderDash: [6, 4],
      tension: 0.35,
      yAxisID: "y",
    });
  }

  const anim = motionQuery.matches ? false : { duration: 350 };
  if (hourlyChart) hourlyChart.destroy();
  hourlyChart = new Chart(qs("hourlyChart").getContext("2d"), {
    type: "line",
    data: { labels: d.hourly.map((h) => h.time), datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: anim,
      plugins: { legend: { labels: { color: "#e2e8f0" } } },
      scales: {
        x: { ticks: { color: "#b6c8dc", maxTicksLimit: 12 }, grid: { color: "rgba(255,255,255,0.06)" } },
        y: { position: "left", ticks: { color: "#fbbf24" }, grid: { color: "rgba(255,255,255,0.06)" } },
        y1: { position: "right", ticks: { color: "#38bdf8" }, grid: { drawOnChartArea: false } },
      },
    },
  });
}

async function loadWeather(city) {
  activeCity = city;
  qs("weatherError").classList.add("hidden");
  document.querySelectorAll(".city-chip").forEach((b) => b.classList.toggle("active", b.dataset.city === city));

  try {
    if (compareCity && compareCity !== city) {
      const cmp = await fetchJSON(`/api/compare?city1=${encodeURIComponent(city)}&city2=${encodeURIComponent(compareCity)}`);
      lastWeatherData = cmp.primary;
      compareWeatherData = cmp.secondary;
    } else {
      lastWeatherData = await fetchJSON(`/api/weather?city=${encodeURIComponent(city)}`);
      compareWeatherData = null;
    }

    qs("liveStatus").textContent = `Loaded weather for ${lastWeatherData.city}: ${fmtTemp(lastWeatherData.current.temp_c)}${unitSuffix()}, ${lastWeatherData.current.condition}.`;
    renderAllViews();
  } catch (e) {
    qs("weatherErrorText").textContent = `Could not load weather for "${city}": ${e.message}`;
    qs("weatherError").classList.remove("hidden");
  }
}

function exportForecastCsv() {
  if (!lastWeatherData || !lastWeatherData.daily?.length) return;
  const cols = ["date", `temp_max_${unit}`, `temp_min_${unit}`, "condition", "precip_prob"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    cols.join(","),
    ...lastWeatherData.daily.map((d) =>
      [esc(d.date), esc(fmtTemp(d.temp_max)), esc(fmtTemp(d.temp_min)), esc(d.condition), esc(d.precip_prob)].join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${lastWeatherData.city.toLowerCase().replace(/\s+/g, "_")}_7day_forecast.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function setUnit(nextUnit) {
  unit = nextUnit;
  qs("btnUnitC").classList.toggle("is-active", unit === "C");
  qs("btnUnitC").setAttribute("aria-pressed", String(unit === "C"));
  qs("btnUnitF").classList.toggle("is-active", unit === "F");
  qs("btnUnitF").setAttribute("aria-pressed", String(unit === "F"));
  renderAllViews();
}

function bindUI() {
  const navBtn = qs("navToggleBtn");
  const navEl = qs("primaryNav");
  navBtn.addEventListener("click", () => {
    const open = navEl.classList.toggle("is-open");
    navBtn.setAttribute("aria-expanded", String(open));
  });
  navEl.querySelectorAll(".nav-link").forEach((l) => l.addEventListener("click", () => {
    navEl.classList.remove("is-open");
    navBtn.setAttribute("aria-expanded", "false");
  }));

  qs("citySearchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = qs("cityInput").value.trim();
    if (val) loadWeather(val);
  });

  qs("compareCitySelect").addEventListener("change", (e) => {
    compareCity = e.target.value;
    loadWeather(activeCity);
  });

  qs("btnUnitC").addEventListener("click", () => setUnit("C"));
  qs("btnUnitF").addEventListener("click", () => setUnit("F"));
  qs("btnResetSky").addEventListener("click", () => sky?.resetCamera());
  qs("retryWeatherBtn").addEventListener("click", () => loadWeather("New Delhi"));
  qs("exportForecastBtn").addEventListener("click", exportForecastCsv);
}

async function init() {
  sky = new AtmosphericSky3D(qs("sky3dCanvas"));
  bindUI();
  try {
    await loadCities();
    await loadWeather(activeCity);
  } catch (e) {
    qs("weatherErrorText").textContent = `Could not initialize weather studio: ${e.message}`;
    qs("weatherError").classList.remove("hidden");
  }
}

init();

// Paste your OpenWeatherMap key here (https://openweathermap.org/api).
// Until the key is added/activated, the app automatically uses the free Open-Meteo API so it still works.
const API_KEY = "YOUR_OPENWEATHERMAP_API_KEY";
const OWM_URL = "https://api.openweathermap.org/data/2.5/weather";

const form = document.getElementById("search-form");
const input = document.getElementById("city-input");
const errorBox = document.getElementById("error");
const loader = document.getElementById("loader");
const result = document.getElementById("result");
const hint = document.getElementById("hint");
const sourceNote = document.getElementById("source");

const THEMES = {
  Clear: ["clear", "☀️"],
  Clouds: ["clouds", "☁️"],
  Rain: ["rain", "🌧️"],
  Drizzle: ["rain", "🌦️"],
  Thunderstorm: ["rain", "⛈️"],
  Snow: ["clouds", "❄️"],
  Mist: ["mist", "🌫️"],
  Haze: ["mist", "🌫️"],
  Fog: ["mist", "🌫️"],
  Smoke: ["mist", "🌫️"],
  Dust: ["mist", "🌫️"],
};

class CityNotFound extends Error {}

form.addEventListener("submit", (e) => {
  e.preventDefault(); // handles both button click and Enter key
  const city = input.value.trim();
  if (!city) return showError("Please enter a city name.");
  getWeather(city);
});

async function getWeather(city) {
  setLoading(true);
  try {
    let data, source = "OpenWeatherMap";
    const hasKey = API_KEY && !API_KEY.startsWith("YOUR_");
    try {
      if (!hasKey) throw new Error("no-key");
      data = await fetchOpenWeather(city);
    } catch (err) {
      if (err instanceof CityNotFound) throw err;
      // key missing, not active yet, or service issue -> fall back
      data = await fetchOpenMeteo(city);
      source = "Open-Meteo (OpenWeatherMap key not active yet)";
    }
    render(data, source);
  } catch (err) {
    if (err instanceof CityNotFound) showError(`"${city}" was not found. Check the spelling and try again.`);
    else if (err instanceof TypeError) showError("Network error. Check your internet connection.");
    else showError("Weather service is unavailable right now. Try again soon.");
  } finally {
    setLoading(false);
  }
}

async function fetchOpenWeather(city) {
  const res = await fetch(`${OWM_URL}?q=${encodeURIComponent(city)}&units=metric&appid=${API_KEY}`);
  if (res.status === 404) throw new CityNotFound();
  if (!res.ok) throw new Error("owm-failed");
  return res.json();
}

const CODE_MAP = (c) =>
  c === 0 || c === 1 ? ["Clear", "clear sky"] :
  c === 2 ? ["Clouds", "partly cloudy"] :
  c === 3 ? ["Clouds", "overcast"] :
  c === 45 || c === 48 ? ["Mist", "foggy"] :
  c >= 51 && c <= 57 ? ["Drizzle", "drizzle"] :
  (c >= 61 && c <= 67) || (c >= 80 && c <= 82) ? ["Rain", "rain"] :
  (c >= 71 && c <= 77) || c === 85 || c === 86 ? ["Snow", "snow"] :
  c >= 95 ? ["Thunderstorm", "thunderstorm"] : ["Clouds", "cloudy"];

async function fetchOpenMeteo(city) {
  const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`);
  if (!g.ok) throw new Error("geo-failed");
  const geo = await g.json();
  if (!geo.results || !geo.results.length) throw new CityNotFound();
  const p = geo.results[0];
  const w = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&wind_speed_unit=kmh`
  );
  if (!w.ok) throw new Error("forecast-failed");
  const c = (await w.json()).current;
  const [main, description] = CODE_MAP(c.weather_code);
  // Convert to the same shape as OpenWeatherMap so render() works for both
  return {
    name: p.name,
    sys: { country: p.country_code },
    weather: [{ main, description }],
    main: { temp: c.temperature_2m, humidity: c.relative_humidity_2m, feels_like: c.apparent_temperature },
    wind: { speed: c.wind_speed_10m / 3.6 }, // km/h -> m/s
  };
}

function render(d, source) {
  const main = d.weather[0].main;
  const [theme, emoji] = THEMES[main] || ["clear", "🌤️"];
  document.body.dataset.theme = theme;
  document.getElementById("emoji").textContent = emoji;
  document.getElementById("city").textContent = `${d.name}, ${d.sys.country}`;
  document.getElementById("condition").textContent = d.weather[0].description;
  document.getElementById("temp").textContent = `${Math.round(d.main.temp)}°C`;
  document.getElementById("humidity").textContent = `${d.main.humidity}%`;
  document.getElementById("wind").textContent = `${(d.wind.speed * 3.6).toFixed(1)} km/h`;
  document.getElementById("feels").textContent = `${Math.round(d.main.feels_like)}°C`;
  sourceNote.textContent = `Data: ${source}`;
  sourceNote.hidden = false;
  errorBox.hidden = true;
  hint.hidden = true;
  result.hidden = false;
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
  result.hidden = true;
  sourceNote.hidden = true;
}

function setLoading(on) {
  loader.hidden = !on;
  if (on) { errorBox.hidden = true; result.hidden = true; }
}

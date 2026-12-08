const WEATHER_ICONS_URL = "https://raw.githubusercontent.com/erikflowers/weather-icons/master/svg/";
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const MAP_LONGITUDE_PADDING = 0.12;
const MAP_LATITUDE_PADDING = 0.07;
const WEATHER_DAYS = 5;
const MAX_CITY_RESULTS = 5;

const weatherCodes = {
  0: ["Ясно", "wi-day-sunny.svg"],
  1: ["Преимущественно ясно", "wi-day-sunny-overcast.svg"],
  2: ["Переменная облачность", "wi-day-cloudy.svg"],
  3: ["Пасмурно", "wi-cloudy.svg"],
  45: ["Туман", "wi-fog.svg"],
  48: ["Изморозь", "wi-fog.svg"],
  51: ["Лёгкая морось", "wi-showers.svg"],
  53: ["Морось", "wi-showers.svg"],
  55: ["Сильная морось", "wi-showers.svg"],
  61: ["Небольшой дождь", "wi-rain.svg"],
  63: ["Дождь", "wi-rain.svg"],
  65: ["Сильный дождь", "wi-rain.svg"],
  71: ["Небольшой снег", "wi-snow.svg"],
  73: ["Снег", "wi-snow.svg"],
  75: ["Сильный снег", "wi-snow.svg"],
  80: ["Кратковременный дождь", "wi-rain.svg"],
  81: ["Ливень", "wi-rain.svg"],
  82: ["Сильный ливень", "wi-rain.svg"],
  95: ["Гроза", "wi-thunderstorm.svg"],
  96: ["Гроза с градом", "wi-thunderstorm.svg"],
  99: ["Сильная гроза с градом", "wi-thunderstorm.svg"]
};

const elements = {
  cityForm: document.querySelector("#search-form"),
  coordinatesForm: document.querySelector("#coordinates-form"),
  cityInput: document.querySelector("#city-input"),
  latitudeInput: document.querySelector("#latitude-input"),
  longitudeInput: document.querySelector("#longitude-input"),
  cityOptions: document.querySelector("#city-options"),
  status: document.querySelector("#status"),
  widgets: document.querySelector("#widgets"),
  emptyState: document.querySelector("#empty-state"),
  widgetTemplate: document.querySelector("#widget-template")
};

let activeController = null;
let latestRequestId = 0;
let isLoading = false;

function getWeatherInfo(code) {
  return weatherCodes[code] || ["Переменная погода", "wi-day-cloudy.svg"];
}

function setStatus(message) {
  elements.status.textContent = message;
}

function setLoading(loading) {
  isLoading = loading;
  document.querySelectorAll(".button").forEach((button) => {
    button.disabled = loading;
    button.setAttribute("aria-busy", String(loading));
  });
}

function getErrorMessage(error) {
  if (error.name === "AbortError") return "Поиск отменён.";
  if (error instanceof TypeError) return "Не удалось связаться с сервисом погоды. Проверьте подключение к интернету.";
  return error.message || "Не удалось загрузить прогноз. Попробуйте ещё раз.";
}

function formatDate(value) {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(new Date(value));
}

async function findCities(cityName, signal) {
  const params = new URLSearchParams({
    name: cityName,
    count: String(MAX_CITY_RESULTS),
    language: "ru",
    format: "json"
  });
  const response = await fetch(`${GEOCODING_URL}?${params}`, { signal });

  if (!response.ok) throw new Error("Сервис поиска городов временно недоступен.");
  const data = await response.json();
  if (!data.results?.length) throw new Error("Город не найден. Проверьте название и попробуйте ещё раз.");

  return data.results;
}

async function fetchForecast(place, signal) {
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    forecast_days: String(WEATHER_DAYS),
    timezone: "auto"
  });
  const response = await fetch(`${FORECAST_URL}?${params}`, { signal });

  if (!response.ok) throw new Error("Сервис прогноза временно недоступен. Попробуйте позже.");
  return response.json();
}

function renderForecast(container, forecast) {
  container.replaceChildren(...forecast.daily.time.map((day, index) => {
    const weather = getWeatherInfo(forecast.daily.weather_code[index]);
    const card = document.createElement("div");
    const title = document.createElement("strong");
    const icon = document.createElement("img");
    const temperatures = document.createElement("p");

    card.className = "forecast-day";
    title.textContent = index === 0
      ? "Сегодня"
      : new Date(`${day}T12:00:00`).toLocaleDateString("ru-RU", { weekday: "short" });
    icon.src = WEATHER_ICONS_URL + weather[1];
    icon.alt = weather[0];
    temperatures.textContent = `${Math.round(forecast.daily.temperature_2m_max[index])}° / ${Math.round(forecast.daily.temperature_2m_min[index])}°`;
    card.append(title, icon, temperatures);
    return card;
  }));
}

function renderMap(container, place) {
  const west = Math.max(-180, place.longitude - MAP_LONGITUDE_PADDING);
  const east = Math.min(180, place.longitude + MAP_LONGITUDE_PADDING);
  const south = Math.max(-90, place.latitude - MAP_LATITUDE_PADDING);
  const north = Math.min(90, place.latitude + MAP_LATITUDE_PADDING);
  const bounds = [west, south, east, north].join(",");

  container.querySelector("iframe").src =
    `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bounds)}&marker=${place.latitude}%2C${place.longitude}`;
}

function renderWidget(place, forecast) {
  const fragment = elements.widgetTemplate.content.cloneNode(true);
  const card = fragment.querySelector(".widget");
  const current = forecast.current;
  const weather = getWeatherInfo(current.weather_code);
  const locationName = [place.name, place.admin1, place.country].filter(Boolean).join(", ");

  card.querySelector(".widget__place").textContent = locationName;
  card.querySelector(".widget__date").textContent = formatDate(current.time);
  card.querySelector(".widget__icon").src = WEATHER_ICONS_URL + weather[1];
  card.querySelector(".widget__icon").alt = weather[0];
  card.querySelector(".widget__temperature").textContent = `${Math.round(current.temperature_2m)}°`;
  card.querySelector(".widget__description").textContent = weather[0];
  card.querySelector(".widget__wind").textContent = `${Math.round(current.wind_speed_10m)} км/ч`;
  card.querySelector(".widget__humidity").textContent = `${current.relative_humidity_2m}%`;
  card.querySelector(".widget__feels-like").textContent = `${Math.round(current.apparent_temperature)}°`;
  card.querySelector(".widget__coordinates").textContent =
    `Координаты: ${place.latitude.toFixed(3)}, ${place.longitude.toFixed(3)}`;

  renderForecast(card.querySelector(".widget__forecast"), forecast);
  renderMap(card.querySelector(".widget__map"), place);
  card.querySelector(".remove-button").addEventListener("click", () => {
    card.remove();
    elements.emptyState.hidden = elements.widgets.querySelectorAll(".widget").length > 0;
  });

  elements.widgets.prepend(card);
  elements.emptyState.hidden = true;
}

async function loadWeather(place) {
  if (isLoading) return;

  activeController?.abort();
  activeController = new AbortController();
  const requestId = ++latestRequestId;
  setLoading(true);
  setStatus("Загружаем прогноз…");

  try {
    const forecast = await fetchForecast(place, activeController.signal);
    if (requestId !== latestRequestId) return;
    renderWidget(place, forecast);
    setStatus("");
  } catch (error) {
    if (requestId === latestRequestId && error.name !== "AbortError") {
      setStatus(getErrorMessage(error));
    }
  } finally {
    if (requestId === latestRequestId) setLoading(false);
  }
}

function showCityOptions(cities) {
  elements.cityOptions.replaceChildren(...cities.map((city) => {
    const option = document.createElement("button");
    const place = {
      ...city,
      name: city.name,
      country: city.country || ""
    };

    option.type = "button";
    option.className = "city-option";
    option.textContent = [city.name, city.admin1, city.country].filter(Boolean).join(", ");
    option.addEventListener("click", () => {
      elements.cityOptions.hidden = true;
      loadWeather(place);
    });
    return option;
  }));
  elements.cityOptions.hidden = cities.length === 0;
}

elements.cityForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isLoading) return;

  const cityName = elements.cityInput.value.trim();
  if (cityName.length < 2) {
    setStatus("Введите название города — не менее двух символов.");
    elements.cityInput.focus();
    return;
  }

  activeController?.abort();
  activeController = new AbortController();
  setLoading(true);
  setStatus("Ищем город…");

  try {
    const cities = await findCities(cityName, activeController.signal);
    showCityOptions(cities);
    if (cities.length === 1) {
      elements.cityOptions.hidden = true;
      await loadWeather({ ...cities[0], country: cities[0].country || "" });
    } else {
      setStatus("Выберите нужный город из списка.");
    }
  } catch (error) {
    if (error.name !== "AbortError") setStatus(getErrorMessage(error));
  } finally {
    setLoading(false);
  }
});

elements.coordinatesForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (isLoading) return;

  const latitudeText = elements.latitudeInput.value.trim();
  const longitudeText = elements.longitudeInput.value.trim();
  const latitude = Number(latitudeText);
  const longitude = Number(longitudeText);

  if (!latitudeText || !longitudeText || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    setStatus("Введите широту и долготу числами.");
    return;
  }
  if (latitude < -90 || latitude > 90) {
    setStatus("Широта должна быть в диапазоне от −90 до 90.");
    return;
  }
  if (longitude < -180 || longitude > 180) {
    setStatus("Долгота должна быть в диапазоне от −180 до 180.");
    return;
  }

  loadWeather({ name: "Точка по координатам", latitude, longitude });
});

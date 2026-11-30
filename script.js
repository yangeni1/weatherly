const WEATHER_ICONS_URL = "https://raw.githubusercontent.com/erikflowers/weather-icons/master/svg/";
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

const weatherCodes = {
  0: ["Ясно", "wi-day-sunny.svg"],
  1: ["Преимущественно ясно", "wi-day-sunny-overcast.svg"],
  2: ["Переменная облачность", "wi-day-cloudy.svg"],
  3: ["Пасмурно", "wi-cloudy.svg"],
  45: ["Туман", "wi-fog.svg"],
  51: ["Морось", "wi-showers.svg"],
  61: ["Дождь", "wi-rain.svg"],
  71: ["Снег", "wi-snow.svg"],
  80: ["Ливень", "wi-rain.svg"],
  95: ["Гроза", "wi-thunderstorm.svg"]
};

const elements = {
  form: document.querySelector("#search-form"),
  coordinatesForm: document.querySelector("#coordinates-form"),
  cityInput: document.querySelector("#city-input"),
  latitudeInput: document.querySelector("#latitude-input"),
  longitudeInput: document.querySelector("#longitude-input"),
  status: document.querySelector("#status"),
  place: document.querySelector("#place"),
  date: document.querySelector("#date"),
  temperature: document.querySelector("#temperature"),
  description: document.querySelector("#description"),
  currentIcon: document.querySelector("#current-icon"),
  wind: document.querySelector("#wind"),
  humidity: document.querySelector("#humidity"),
  feelsLike: document.querySelector("#feels-like"),
  coordinates: document.querySelector("#coordinates"),
  forecastDays: document.querySelector("#forecast-days"),
  map: document.querySelector("#map")
};

function getWeatherInfo(code) {
  return weatherCodes[code] || ["Изменчивая погода", "wi-day-cloudy.svg"];
}

function setStatus(message) {
  elements.status.textContent = message;
}

function formatDate(date) {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(date);
}

async function findCity(cityName) {
  const params = new URLSearchParams({ name: cityName, count: "1", language: "ru", format: "json" });
  const response = await fetch(`${GEOCODING_URL}?${params}`);

  if (!response.ok) throw new Error("Не удалось найти город");
  const data = await response.json();
  if (!data.results?.length) throw new Error("Город не найден");

  return data.results[0];
}

function createCoordinatePlace(latitude, longitude) {
  return {
    name: "Точка на карте",
    country_code: "",
    latitude,
    longitude
  };
}

async function fetchForecast(place) {
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    timezone: "auto"
  });
  const response = await fetch(`${FORECAST_URL}?${params}`);

  if (!response.ok) throw new Error("Сервис погоды временно недоступен");
  return response.json();
}

function renderForecast(data) {
  elements.forecastDays.innerHTML = data.daily.time.map((day, index) => {
    const weather = getWeatherInfo(data.daily.weather_code[index]);
    const title = index === 0
      ? "Сегодня"
      : new Date(day).toLocaleDateString("ru-RU", { weekday: "short" });

    return `<div class="forecast-day">
      <strong>${title}</strong>
      <img src="${WEATHER_ICONS_URL}${weather[1]}" alt="${weather[0]}">
      <b>${Math.round(data.daily.temperature_2m_max[index])}°</b>
      / <span>${Math.round(data.daily.temperature_2m_min[index])}°</span>
    </div>`;
  }).join("");
}

function renderMap(place) {
  const left = place.longitude - 0.12;
  const right = place.longitude + 0.12;
  const top = place.latitude + 0.07;
  const bottom = place.latitude - 0.07;
  const bbox = `${left}%2C${bottom}%2C${right}%2C${top}`;

  elements.map.src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&marker=${place.latitude}%2C${place.longitude}`;
}

function renderWeather(place, data) {
  const current = data.current;
  const weather = getWeatherInfo(current.weather_code);

  elements.place.textContent = `${place.name}, ${place.country_code || ""}`;
  elements.date.textContent = formatDate(new Date(current.time));
  elements.temperature.textContent = `${Math.round(current.temperature_2m)}°`;
  elements.description.textContent = weather[0];
  elements.currentIcon.src = WEATHER_ICONS_URL + weather[1];
  elements.currentIcon.alt = weather[0];
  elements.wind.textContent = `${Math.round(current.wind_speed_10m)} км/ч`;
  elements.humidity.textContent = `${current.relative_humidity_2m}%`;
  elements.feelsLike.textContent = `${Math.round(current.apparent_temperature)}°`;
  elements.coordinates.textContent = `Координаты: ${place.latitude.toFixed(2)}, ${place.longitude.toFixed(2)}`;

  renderForecast(data);
  renderMap(place);
}

async function loadWeather(cityName) {
  setStatus("Загружаем прогноз…");

  try {
    const place = await findCity(cityName);
    const forecast = await fetchForecast(place);
    renderWeather(place, forecast);
    setStatus("");
  } catch (error) {
    setStatus(error.message);
  }
}

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const cityName = elements.cityInput.value.trim();

  if (cityName.length < 2) {
    setStatus("Введите название города (минимум 2 символа)");
    return;
  }

  loadWeather(cityName);
});

elements.coordinatesForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const latitude = Number(elements.latitudeInput.value);
  const longitude = Number(elements.longitudeInput.value);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    setStatus("Широта должна быть числом от -90 до 90");
    return;
  }

  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    setStatus("Долгота должна быть числом от -180 до 180");
    return;
  }

  loadWeatherByCoordinates(latitude, longitude);
});

async function loadWeatherByCoordinates(latitude, longitude) {
  setStatus("Загружаем прогноз…");

  try {
    const place = createCoordinatePlace(latitude, longitude);
    const forecast = await fetchForecast(place);
    renderWeather(place, forecast);
    setStatus("");
  } catch (error) {
    setStatus(error.message);
  }
}

loadWeather("Москва");

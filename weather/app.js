// Skyline Weather — 演示数据驱动的天气预报页面
// 没有真实 API 调用，使用确定性的伪数据，按城市名生成稳定结果。

const conditions = [
  { key: "sunny",       label: "晴",       icon: "☀️" },
  { key: "partly",      label: "多云",     icon: "⛅" },
  { key: "cloudy",      label: "阴",       icon: "☁️" },
  { key: "rain",        label: "小雨",     icon: "🌧️" },
  { key: "thunder",     label: "雷阵雨",   icon: "⛈️" },
  { key: "snow",        label: "小雪",     icon: "🌨️" },
  { key: "fog",         label: "雾",       icon: "🌫️" },
  { key: "windy",       label: "大风",     icon: "🌬️" },
];

const weekdayNames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

// 简单 hash → 用作伪随机种子，让同一城市的数据保持稳定
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand, arr) {
  return arr[Math.floor(rand() * arr.length)];
}

function range(rand, min, max) {
  return Math.round(min + rand() * (max - min));
}

function formatDate(d) {
  const w = weekdayNames[d.getDay()];
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${w}`;
}

function pad(n) { return String(n).padStart(2, "0"); }

function generateWeather(city) {
  const seed = hashSeed(city.toLowerCase().trim());
  const rand = mulberry32(seed);

  // 基础温度 -5 ~ 32
  const base = range(rand, -5, 32);
  const nowCondition = pick(rand, conditions);
  const humidity = range(rand, 30, 90);
  const wind = range(rand, 3, 32);
  const uv = range(rand, 0, 11);
  const pressure = range(rand, 998, 1028);
  const visibility = range(rand, 4, 25);
  const precip = nowCondition.key === "rain" || nowCondition.key === "thunder" || nowCondition.key === "snow"
    ? range(rand, 50, 95)
    : range(rand, 0, 30);
  const aqiVal = range(rand, 18, 180);
  const dew = base - range(rand, 4, 12);

  const sunriseH = range(rand, 5, 7);
  const sunriseM = range(rand, 0, 59);
  const sunsetH = range(rand, 17, 19);
  const sunsetM = range(rand, 0, 59);

  // 24 小时逐时
  const hourly = [];
  const startHour = new Date().getHours();
  for (let i = 0; i < 24; i++) {
    const hour = (startHour + i) % 24;
    const diurnal = Math.sin(((hour - 6) / 24) * Math.PI * 2) * 5;
    const t = Math.round(base + diurnal + (rand() - 0.5) * 3);
    const cond = i === 0 ? nowCondition : pick(rand, conditions);
    const rain = cond.key === "rain" || cond.key === "thunder" ? range(rand, 40, 90) : range(rand, 0, 25);
    hourly.push({ hour, temp: t, cond, rain });
  }

  // 7 日预报
  const forecast = [];
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const cond = i === 0 ? nowCondition : pick(rand, conditions);
    const high = base + range(rand, 1, 8);
    const low = base - range(rand, 2, 9);
    forecast.push({
      date: d,
      name: i === 0 ? "今天" : i === 1 ? "明天" : weekdayNames[d.getDay()],
      cond,
      high,
      low,
    });
  }

  let aqiLabel = "优";
  if (aqiVal > 150) aqiLabel = "重度";
  else if (aqiVal > 100) aqiLabel = "中度";
  else if (aqiVal > 50) aqiLabel = "良";

  return {
    city,
    now: {
      temp: base,
      feels: base - range(rand, -2, 4),
      condition: nowCondition,
      humidity,
      wind,
      uv,
      pressure,
    },
    details: {
      sunrise: `${pad(sunriseH)}:${pad(sunriseM)}`,
      sunset: `${pad(sunsetH)}:${pad(sunsetM)}`,
      visibility,
      precip,
      aqi: `${aqiVal} ${aqiLabel}`,
      dew,
    },
    hourly,
    forecast,
  };
}

function render(data) {
  document.getElementById("cityName").textContent = data.city;
  document.getElementById("dateText").textContent = formatDate(new Date());

  document.getElementById("tempNow").textContent = data.now.temp;
  document.getElementById("conditionText").textContent = data.now.condition.label;
  document.getElementById("weatherIcon").textContent = data.now.condition.icon;
  document.getElementById("feelsLike").textContent = `体感温度 ${data.now.feels}°`;

  document.getElementById("humidity").textContent = `${data.now.humidity}%`;
  document.getElementById("wind").textContent = `${data.now.wind} km/h`;
  document.getElementById("uv").textContent = data.now.uv;
  document.getElementById("pressure").textContent = `${data.now.pressure} hPa`;

  document.getElementById("sunrise").textContent = data.details.sunrise;
  document.getElementById("sunset").textContent = data.details.sunset;
  document.getElementById("visibility").textContent = `${data.details.visibility} km`;
  document.getElementById("precip").textContent = `${data.details.precip}%`;
  document.getElementById("aqi").textContent = data.details.aqi;
  document.getElementById("dew").textContent = `${data.details.dew}°`;

  // 逐时
  const track = document.getElementById("hourlyTrack");
  track.innerHTML = "";
  data.hourly.forEach((h, idx) => {
    const el = document.createElement("div");
    el.className = "hour" + (idx === 0 ? " now" : "");
    el.innerHTML = `
      <span class="hour-time">${idx === 0 ? "现在" : pad(h.hour) + ":00"}</span>
      <span class="hour-icon">${h.cond.icon}</span>
      <span class="hour-temp">${h.temp}°</span>
      <span class="hour-rain">💧 ${h.rain}%</span>
    `;
    track.appendChild(el);
  });

  // 7 日
  const list = document.getElementById("forecastList");
  list.innerHTML = "";

  const allHighs = data.forecast.map(d => d.high);
  const allLows = data.forecast.map(d => d.low);
  const max = Math.max(...allHighs);
  const min = Math.min(...allLows);
  const span = Math.max(1, max - min);

  data.forecast.forEach(d => {
    const left = ((d.low - min) / span) * 100;
    const right = 100 - ((d.high - min) / span) * 100;
    const li = document.createElement("li");
    li.className = "forecast-day";
    li.innerHTML = `
      <span class="day-name">${d.name}</span>
      <span class="day-icon">${d.cond.icon}</span>
      <span class="day-low">${d.low}°</span>
      <span class="day-bar">
        <span class="day-bar-fill" style="left:${left}%; right:${right}%"></span>
      </span>
      <span class="day-high">${d.high}°</span>
    `;
    list.appendChild(li);
  });
}

function load(city) {
  const data = generateWeather(city);
  render(data);
}

document.getElementById("searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("searchInput");
  const value = input.value.trim();
  if (!value) return;
  load(value);
  input.blur();
});

// 初始加载：尝试根据本地时区/语言猜一个默认城市
const defaultCity = (() => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const cityFromTz = tz.split("/").pop();
    if (cityFromTz) return decodeURIComponent(cityFromTz).replace(/_/g, " ");
  } catch (_) {}
  return "北京";
})();

document.getElementById("searchInput").value = defaultCity;
load(defaultCity);

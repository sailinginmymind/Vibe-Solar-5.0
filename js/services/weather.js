const CACHE_KEY = 'vibe_solar_weather_v3';
const TTL = 15 * 60 * 1000;

function readCache(key) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
    return all[key] || null;
  } catch { return null; }
}
function writeCache(key, data) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
    all[key] = { ts: Date.now(), data };
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch { /* local storage can be disabled or full */ }
}

export const Weather = {
  async forecast(lat, lon, { force = false } = {}) {
    const latitude = Number(lat), longitude = Number(lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new Error('Coordinate geografiche non valide');
    }
    const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
    const cached = readCache(key);
    if (!force && cached && Date.now() - cached.ts < TTL) {
      return { ...cached.data, cacheStatus: 'fresh-cache' };
    }

    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', latitude);
    url.searchParams.set('longitude', longitude);
    url.searchParams.set('current',
      'temperature_2m,apparent_temperature,relative_humidity_2m,cloud_cover,wind_speed_10m,wind_gusts_10m,shortwave_radiation,direct_normal_irradiance,diffuse_radiation,precipitation,weather_code,is_day');
    url.searchParams.set('hourly',
      'temperature_2m,apparent_temperature,relative_humidity_2m,cloud_cover,shortwave_radiation,direct_normal_irradiance,diffuse_radiation,wind_speed_10m,precipitation_probability,precipitation,weather_code');
    url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,shortwave_radiation_sum');
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('forecast_days', '7');
    url.searchParams.set('temperature_unit', 'celsius');
    url.searchParams.set('wind_speed_unit', 'kmh');
    url.searchParams.set('precipitation_unit', 'mm');

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), 12000) : null;
    try {
      const response = await fetch(url, controller ? { signal: controller.signal } : {});
      if (!response.ok) throw new Error(`Meteo HTTP ${response.status}`);
      const data = await response.json();
      if (!data.current || !data.hourly?.time?.length) throw new Error('Risposta meteo incompleta');
      const normalized = {
        ...data, fetchedAt: new Date().toISOString(),
        lat: latitude, lon: longitude, cacheStatus: 'live'
      };
      writeCache(key, normalized);
      return normalized;
    } catch (error) {
      if (cached?.data) {
        return { ...cached.data, cacheStatus: 'stale-cache', cacheError: error.message };
      }
      if (error?.name === 'AbortError') throw new Error('Servizio meteo non raggiungibile: timeout');
      throw error;
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }
};

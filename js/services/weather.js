const CACHE_KEY = 'vibe_solar_weather_v1';
const TTL = 15 * 60 * 1000;

function readCache(key) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
    return all[key] || null;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
    all[key] = { ts: Date.now(), data };
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    /* cache non disponibile */
  }
}

export const Weather = {
  async forecast(lat, lon, { force = false } = {}) {
    const key = `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;

    if (!force) {
      const cached = readCache(key);
      if (cached && Date.now() - cached.ts < TTL) return cached.data;
    }

    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', lat);
    url.searchParams.set('longitude', lon);
    url.searchParams.set(
      'current',
      [
        'temperature_2m',
        'relative_humidity_2m',
        'cloud_cover',
        'wind_speed_10m',
        'shortwave_radiation',
        'direct_normal_irradiance',
        'diffuse_radiation',
        'precipitation'
      ].join(',')
    );
    url.searchParams.set(
      'hourly',
      [
        'temperature_2m',
        'cloud_cover',
        'shortwave_radiation',
        'direct_normal_irradiance',
        'diffuse_radiation',
        'wind_speed_10m',
        'precipitation_probability'
      ].join(',')
    );
    url.searchParams.set('daily', 'sunrise,sunset,shortwave_radiation_sum');
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('forecast_days', '7');

    const response = await fetch(url);
    if (!response.ok) throw new Error(`Meteo HTTP ${response.status}`);

    const data = await response.json();
    if (!data.current || !data.hourly?.time?.length) {
      throw new Error('Risposta meteo incompleta');
    }

    const normalized = {
      ...data,
      fetchedAt: new Date().toISOString(),
      lat: Number(lat),
      lon: Number(lon)
    };

    writeCache(key, normalized);
    return normalized;
  }
};
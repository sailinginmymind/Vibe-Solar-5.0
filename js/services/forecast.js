import { SolarEngine } from '../engines/solar.js';

function parseTime(value, utcOffsetSeconds = 0) {
  if (typeof value !== 'string') return null;
  // Open-Meteo's timezone=auto returns local wall-clock timestamps without an
  // offset. Convert them using the API's explicit UTC offset, not browser TZ.
  const local = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (local) {
    const [, y, mo, d, h, mi, sec = '0'] = local;
    return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec) - utcOffsetSeconds * 1000);
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function sameLocalDay(a, b, offsetSeconds) {
  const shiftedA = new Date(a.getTime() + offsetSeconds * 1000);
  const shiftedB = new Date(b.getTime() + offsetSeconds * 1000);
  return shiftedA.getUTCFullYear() === shiftedB.getUTCFullYear() &&
    shiftedA.getUTCMonth() === shiftedB.getUTCMonth() &&
    shiftedA.getUTCDate() === shiftedB.getUTCDate();
}

function intervalHours(times, index, offset) {
  if (index + 1 < times.length) {
    const next = parseTime(times[index + 1], offset);
    const current = parseTime(times[index], offset);
    if (next && current && next > current) return Math.min(3, (next - current) / 3600000);
  }
  return 1;
}

function nearestIndex(series, now) {
  if (!series.length) return -1;
  let best = 0;
  for (let i = 1; i < series.length; i++) {
    if (Math.abs(new Date(series[i].time) - now) <
        Math.abs(new Date(series[best].time) - now)) best = i;
  }
  return best;
}

export const Forecast = {
  build(system, weather, location, now = new Date()) {
    const lat = Number(location?.lat ?? system.lat ?? weather?.latitude ?? 43);
    const lon = Number(location?.lon ?? system.lon ?? weather?.longitude ?? 10);
    if (weather?.hourly?.time?.length) {
      const times = weather.hourly.time;
      const h = weather.hourly;
      const offset = Number(weather.utc_offset_seconds) || 0;
      const series = times.map((t, i) => {
        const date = parseTime(t, offset) || now;
        const result = SolarEngine.powerFromIrradiance(system, {
          lat, lon, date,
          ambient: Number.isFinite(Number(h.temperature_2m?.[i])) ? Number(h.temperature_2m[i]) : 25,
          cloud: Number.isFinite(Number(h.cloud_cover?.[i])) ? Number(h.cloud_cover[i]) : 0,
          ghi: Number.isFinite(Number(h.shortwave_radiation?.[i])) ? Number(h.shortwave_radiation[i]) : NaN,
          dni: Number.isFinite(Number(h.direct_normal_irradiance?.[i])) ? Number(h.direct_normal_irradiance[i]) : NaN,
          dhi: Number.isFinite(Number(h.diffuse_radiation?.[i])) ? Number(h.diffuse_radiation[i]) : NaN
        });
        const durationHours = intervalHours(times, i, offset);
        return {
          time: date.toISOString(), hour: new Date(date.getTime() + offset * 1000).getUTCHours(),
          power: result.power, poa: result.poa, cellTemp: result.cellTemp,
          ambient: Number(h.temperature_2m?.[i]) || 25,
          cloud: Number(h.cloud_cover?.[i]) || 0,
          durationHours, energyWh: result.power * durationHours,
          source: 'forecast'
        };
      });
      const todaySeries = series.filter(s => sameLocalDay(new Date(s.time), now, offset));
      const dailyWh = todaySeries.reduce((sum, s) => sum + s.energyWh, 0);
      const currentIndex = nearestIndex(series, now);
      const current = currentIndex >= 0 ? series[currentIndex] : null;
      return {
        source: 'forecast', series, todaySeries, current, currentIndex, dailyWh,
        updatedAt: weather.fetchedAt || null, lat, lon,
        timezone: weather.timezone || null, utcOffsetSeconds: offset
      };
    }

    const hour = now.getHours() + now.getMinutes() / 60;
    const profile = SolarEngine.profile(
      SolarEngine.installedWp(system), 20, Number(system.tilt) || 30, 25,
      { losses: Number.isFinite(Number(system.losses)) ? Number(system.losses) : 0.14,
        tempCoeff: Number(system.tempCoeff) || -0.004 }
    );
    const todaySeries = profile.map(p => {
      const time = new Date(now.getFullYear(), now.getMonth(), now.getDate(), p.hour);
      return { ...p, time: time.toISOString(), durationHours: 1,
        energyWh: p.power, source: 'simulation' };
    });
    const currentIndex = Math.min(23, Math.max(0, Math.floor(hour)));
    const current = todaySeries[currentIndex] || todaySeries[0];
    const dailyWh = todaySeries.reduce((sum, p) => sum + p.energyWh, 0);
    return {
      source: 'simulation', series: todaySeries, todaySeries, current,
      currentIndex, dailyWh, updatedAt: null, lat, lon, timezone: null,
      utcOffsetSeconds: 0
    };
  }
};

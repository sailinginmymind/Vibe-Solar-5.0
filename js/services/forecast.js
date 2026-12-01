import { SolarEngine } from '../engines/solar.js';

function parseTime(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function indexForNow(times, now) {
  let index = 0;
  for (let i = 0; i < times.length; i++) {
    const d = parseTime(times[i]);
    if (d && d <= now) index = i;
  }
  return index;
}

export const Forecast = {
  build(system, weather, location, now = new Date()) {
    const lat = Number(location?.lat ?? system.lat ?? weather?.latitude ?? 43);
    const lon = Number(location?.lon ?? system.lon ?? weather?.longitude ?? 0);

    if (weather?.hourly?.time?.length) {
      const times = weather.hourly.time;
      const h = weather.hourly;

      const series = times.map((t, i) => {
        const date = parseTime(t) || now;

        const result = SolarEngine.powerFromIrradiance(system, {
          lat,
          lon,
          date,
          ambient: Number(h.temperature_2m?.[i]) || 25,
          cloud: Number(h.cloud_cover?.[i]) || 0,
          ghi: Number(h.shortwave_radiation?.[i]),
          dni: Number(h.direct_normal_irradiance?.[i]),
          dhi: Number(h.diffuse_radiation?.[i])
        });

        return {
          time: date.toISOString(),
          hour: date.getHours(),
          power: result.power,
          poa: result.poa,
          cellTemp: result.cellTemp,
          ambient: Number(h.temperature_2m?.[i]) || 25,
          cloud: Number(h.cloud_cover?.[i]) || 0,
          source: 'forecast'
        };
      });

      const currentIndex = indexForNow(times, now);
      const current = series[currentIndex] || series[0];
      const todaySeries = series.filter(s => sameDay(new Date(s.time), now));
      const dailyWh = todaySeries.reduce((sum, s) => sum + s.power, 0);

      return {
        source: 'forecast',
        series,
        todaySeries,
        current,
        dailyWh,
        updatedAt: weather.fetchedAt,
        lat,
        lon
      };
    }

    const hour = now.getHours() + now.getMinutes() / 60;
    const cloud = 20;
    const temp = 25;

    const profile = SolarEngine.profile(
      (Number(system.panels) || 0) * (Number(system.panelCount) || 0),
      cloud,
      Number(system.tilt) || 30,
      temp,
      {
        azimuth: Number(system.azimuth) || 180,
        losses: Number(system.losses) || 0.14,
        tempCoeff: Number(system.tempCoeff) || -0.004,
        noct: Number(system.noct) || 45
      }
    );

    const todaySeries = profile.map(p => ({
      ...p,
      time: new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        p.hour
      ).toISOString(),
      source: 'simulation'
    }));

    const current =
      todaySeries[Math.min(23, Math.max(0, Math.floor(hour)))] ||
      todaySeries[0];

    const dailyWh = todaySeries.reduce((sum, p) => sum + p.power, 0);

    return {
      source: 'simulation',
      series: todaySeries,
      todaySeries,
      current,
      dailyWh,
      updatedAt: null,
      lat,
      lon
    };
  }
};
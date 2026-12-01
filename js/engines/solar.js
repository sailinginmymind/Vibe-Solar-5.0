const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const rad = d => d * Math.PI / 180;
const deg = r => r * 180 / Math.PI;
const finite = (v, fallback) => Number.isFinite(Number(v)) ? Number(v) : fallback;

function dayOfYearUTC(date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86400000);
}

// Solar position is calculated from UTC + longitude. This avoids DST and
// browser-timezone errors when the selected installation is in another zone.
function solarPosition(lat, lon, date) {
  const day = dayOfYearUTC(date);
  const hourUTC = date.getUTCHours() + date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600;
  const gamma = 2 * Math.PI / 365 * (day - 1 + (hourUTC - 12) / 24);
  const decl = 0.006918 - 0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) -
    0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) -
    0.040849 * Math.sin(2 * gamma));
  const solarMinutes = hourUTC * 60 + eot + 4 * finite(lon, 0);
  const hourAngle = rad(solarMinutes / 4 - 180);
  const latR = rad(finite(lat, 0));
  const sinElev = Math.sin(latR) * Math.sin(decl) +
    Math.cos(latR) * Math.cos(decl) * Math.cos(hourAngle);
  const elevation = deg(Math.asin(clamp(sinElev, -1, 1)));
  const zenith = Math.acos(clamp(sinElev, -1, 1));
  const azimuth = (deg(Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR)
  )) + 180 + 360) % 360;
  return { elevation, azimuth, declination: deg(decl), hourAngle: deg(hourAngle), zenith: deg(zenith) };
}

function incidenceCos(sunElev, sunAz, tilt, panelAz) {
  return Math.sin(rad(sunElev)) * Math.cos(rad(tilt)) +
    Math.cos(rad(sunElev)) * Math.sin(rad(tilt)) * Math.cos(rad(sunAz - panelAz));
}

function poaIrradiance({ sun, dni, dhi, ghi, cloud, tilt, azimuth }) {
  if (!sun || sun.elevation <= 0) return 0;
  const cosInc = Math.max(0, incidenceCos(sun.elevation, sun.azimuth, tilt, azimuth));
  const direct = Math.max(0, finite(dni, 0)) * cosInc;
  const diffuse = Number.isFinite(dhi)
    ? Math.max(0, dhi)
    : Math.max(0, finite(ghi, 0)) * (0.15 + 0.5 * clamp(finite(cloud, 0), 0, 100) / 100);
  const ghiValue = Number.isFinite(ghi) ? Math.max(0, ghi) : direct + diffuse;
  const tiltedDiffuse = diffuse * (1 + Math.cos(rad(tilt))) / 2;
  const groundReflected = ghiValue * 0.2 * (1 - Math.cos(rad(tilt))) / 2;
  return Math.max(0, direct + tiltedDiffuse + groundReflected);
}

export const SolarEngine = {
  solarPosition,

  installedWp(system) {
    return Math.max(0, finite(system?.panels, 0)) *
      Math.max(0, finite(system?.panelCount, 0));
  },

  powerFromIrradiance(system, opts = {}) {
    const wp = this.installedWp(system);
    const ambient = finite(opts.ambient, 25);
    const tilt = clamp(finite(system.tilt, 30), 0, 90);
    const azimuth = ((finite(system.azimuth, 180) % 360) + 360) % 360;
    const date = opts.date instanceof Date ? opts.date : new Date();
    const lat = finite(opts.lat, 43);
    const lon = finite(opts.lon, 10);
    if (wp <= 0) return { power: 0, poa: 0, cellTemp: ambient, sun: null };

    const sun = solarPosition(lat, lon, date);
    if (sun.elevation <= 0) return { power: 0, poa: 0, cellTemp: ambient, sun };

    const poa = poaIrradiance({
      sun,
      dni: Number.isFinite(opts.dni) ? opts.dni : 0,
      dhi: Number.isFinite(opts.dhi) ? opts.dhi : NaN,
      ghi: Number.isFinite(opts.ghi) ? opts.ghi : NaN,
      cloud: finite(opts.cloud, 0),
      tilt,
      azimuth
    });
    const noct = Math.max(20, finite(system.noct, 45));
    const cellTemp = ambient + (poa / 800) * (noct - 20);
    const tempCoeff = finite(system.tempCoeff, -0.004);
    const losses = clamp(finite(system.losses, 0.14), 0, 0.6);
    const tempFactor = Math.max(0, 1 + tempCoeff * (cellTemp - 25));
    const inverterLimit = Math.max(0, finite(system.inverterLimitW, 0));
    let power = Math.max(0, wp * (poa / 1000) * tempFactor * (1 - losses));
    if (inverterLimit > 0) power = Math.min(power, inverterLimit);
    return { power, poa, cellTemp, sun };
  },

  // Approximation for offline/demo mode only; never presented as measured data.
  power({ wp, hour, cloud = 20, tilt = 30, temp = 25, losses = 0.14, tempCoeff = -0.004 }) {
    if (!wp || hour < 5 || hour > 21) return 0;
    const daylight = Math.max(0, Math.sin(Math.PI * (hour - 5) / 16));
    const weather = 1 - clamp(cloud, 0, 100) / 100 * 0.75;
    const tiltFactor = 0.85 + 0.15 * Math.cos(rad(tilt - 30));
    const tempFactor = Math.max(0, 1 + tempCoeff * (temp - 25));
    return Math.max(0, wp * daylight * weather * tiltFactor * (1 - clamp(losses, 0, 0.6)) * tempFactor);
  },

  profile(wp, cloud = 20, tilt = 30, temp = 25, opts = {}) {
    return Array.from({ length: 24 }, (_, hour) => ({
      hour, power: this.power({ wp, hour, cloud, tilt, temp, ...opts })
    }));
  },

  dailyWh(wp, cloud = 20, tilt = 30, temp = 25, opts = {}) {
    return this.profile(wp, cloud, tilt, temp, opts).reduce((sum, p) => sum + p.power, 0);
  },

  batteryWh(ah, voltage) {
    return Math.max(0, finite(ah, 0) * Math.max(0, finite(voltage, 12)));
  },

  optimalTilt(latitude = 43) {
    return clamp(Math.round(Math.abs(finite(latitude, 43)) * 0.7), 10, 60);
  }
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const rad = d => d * Math.PI / 180;
const deg = r => r * 180 / Math.PI;

function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date - start) / 86400000);
}

function solarPosition(lat, lon, date) {
  const d = dayOfYear(date);
  const decl = 23.45 * Math.sin(rad(360 * (284 + d) / 365));
  const B = rad(360 * (d - 81) / 364);
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const localMinutes = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  const tzOffset = -date.getTimezoneOffset();
  const solarTime = localMinutes + eot + 4 * lon - tzOffset;
  const hourAngle = rad(solarTime / 4 - 180);
  const latR = rad(lat);
  const decR = rad(decl);

  const sinElev =
    Math.sin(latR) * Math.sin(decR) +
    Math.cos(latR) * Math.cos(decR) * Math.cos(hourAngle);

  const elevation = deg(Math.asin(clamp(sinElev, -1, 1)));
  const cosElev = Math.cos(Math.asin(clamp(sinElev, -1, 1))) || 1e-6;

  let azimuth = deg(
    Math.acos(
      clamp(
        (Math.sin(decR) - Math.sin(latR) * sinElev) / cosElev,
        -1,
        1
      )
    )
  );

  if (hourAngle > 0) azimuth = 360 - azimuth;

  return {
    elevation,
    azimuth,
    declination: decl,
    hourAngle: deg(hourAngle)
  };
}

function incidenceCos(sunElev, sunAz, tilt, panelAz) {
  return (
    Math.sin(rad(sunElev)) * Math.cos(rad(tilt)) +
    Math.cos(rad(sunElev)) *
      Math.sin(rad(tilt)) *
      Math.cos(rad(sunAz - panelAz))
  );
}

function poaIrradiance({ sun, dni, dhi, ghi, cloud, tilt, azimuth }) {
  if (!sun || sun.elevation <= 0) return 0;

  const cosInc = Math.max(
    0,
    incidenceCos(sun.elevation, sun.azimuth, tilt, azimuth)
  );

  const direct = Number.isFinite(dni) ? Math.max(0, dni) * cosInc : 0;

  let diffuse;
  if (Number.isFinite(dhi)) {
    diffuse = Math.max(0, dhi);
  } else {
    const g = Number.isFinite(ghi) ? Math.max(0, ghi) : 0;
    diffuse = g * (0.15 + 0.5 * clamp(cloud, 0, 100) / 100);
  }

  const ghiValue = Number.isFinite(ghi)
    ? Math.max(0, ghi)
    : direct + diffuse;

  const tiltedDiffuse = diffuse * (1 + Math.cos(rad(tilt))) / 2;
  const groundReflected =
    ghiValue * 0.2 * (1 - Math.cos(rad(tilt))) / 2;

  return Math.max(0, direct + tiltedDiffuse + groundReflected);
}

export const SolarEngine = {
  solarPosition,

  powerFromIrradiance(system, opts = {}) {
    const wp = Math.max(0, Number(system.panels) || 0) *
      Math.max(0, Number(system.panelCount) || 0);
    const ambient = Number(opts.ambient) || 25;
    const cloud = Number(opts.cloud) || 0;
    const tilt = clamp(Number(system.tilt) || 30, 0, 90);
    const azimuth = Number(system.azimuth) || 180;
    const date = opts.date || new Date();
    const lat = Number(opts.lat) || 43;
    const lon = Number(opts.lon) || 0;

    if (wp <= 0) {
      return { power: 0, poa: 0, cellTemp: ambient, sun: null };
    }

    const sun = solarPosition(lat, lon, date);
    if (sun.elevation <= 0) {
      return { power: 0, poa: 0, cellTemp: ambient, sun };
    }

    const poa = poaIrradiance({
      sun,
      dni: Number(opts.dni),
      dhi: Number(opts.dhi),
      ghi: Number(opts.ghi),
      cloud,
      tilt,
      azimuth
    });

    const noct = Number(system.noct) || 45;
    const cellTemp = ambient + (poa / 800) * (noct - 20);

    const tempCoeff = Number.isFinite(Number(system.tempCoeff))
      ? Number(system.tempCoeff)
      : -0.004;

    const losses = clamp(Number(system.losses) || 0.14, 0, 0.6);
    const tempFactor = Math.max(0.1, 1 + tempCoeff * (cellTemp - 25));

    const power = Math.max(
      0,
      wp * (poa / 1000) * tempFactor * (1 - losses)
    );

    return { power, poa, cellTemp, sun };
  },

  // Fallback sintetico usato quando non ci sono dati meteo.
  power({
    wp,
    hour,
    cloud = 20,
    tilt = 30,
    temp = 25,
    losses = 0.14,
    tempCoeff = -0.004
  }) {
    if (!wp || hour <= 6 || hour >= 19) return 0;

    const daylight = Math.sin(Math.PI * (hour - 6) / 13);
    const sunAltitude = Math.max(5, Math.sin(Math.PI * (hour - 6) / 13) * 62);
    const idealTilt = 90 - sunAltitude;
    const incidence = Math.max(
      0.15,
      Math.cos(Math.abs(tilt - idealTilt) * Math.PI / 180)
    );
    const weather = 1 - clamp(cloud, 0, 100) * 0.0075;
    const tempFactor = 1 + tempCoeff * Math.max(0, temp - 25);
    const systemLoss = 1 - clamp(losses, 0, 0.6);

    return Math.max(
      0,
      wp * daylight * weather * incidence * systemLoss * tempFactor
    );
  },

  profile(wp, cloud = 20, tilt = 30, temp = 25, opts = {}) {
    return Array.from({ length: 24 }, (_, hour) => ({
      hour,
      power: this.power({ wp, hour, cloud, tilt, temp, ...opts })
    }));
  },

  dailyWh(wp, cloud = 20, tilt = 30, temp = 25, opts = {}) {
    return this.profile(wp, cloud, tilt, temp, opts).reduce(
      (sum, p) => sum + p.power,
      0
    );
  },

  batteryWh(ah, voltage) {
    return Math.max(0, (Number(ah) || 0) * Math.max(1, Number(voltage) || 12));
  },

  optimalTilt(latitude = 43) {
    return clamp(Math.round(Math.abs(latitude) * 0.7), 10, 60);
  }
};
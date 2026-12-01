import { Storage } from './core/storage.js';
import { API } from './core/api.js';
import { Auth } from './core/auth.js';
import { SolarEngine } from './engines/solar.js';
import { BatteryEngine } from './engines/battery.js';
import { EnergyEngine } from './engines/energy.js';
import { Weather } from './services/weather.js';
import { LocationService } from './services/location.js';
import { Forecast } from './services/forecast.js';
import { LoadEngine } from './engines/loads.js';
import { ControlCenter } from './engines/control-center.js';

const $ = id => document.getElementById(id);
const today = new Date();
const fmt = n =>
  new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 }).format(
    Number.isFinite(Number(n)) ? Number(n) : 0
  );
const num = (v, d) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
};
const uid = () =>
  `sys_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const DEFAULTS = {
  panels: 200, // Wp del singolo pannello
  panelCount: 2,
  panelPowerMode: 'per-panel',
  batteryAh: 100,
  voltage: 12,
  powerStationWh: 0,
  tilt: 30,
  azimuth: 180,
  soc: 65,
  dod: 80,
  chargeEff: 95,
  dischargeEff: 95,
  maxChargeW: 0,
  maxDischargeW: 0,
  losses: 0.14,
  tempCoeff: -0.004,
  noct: 45,
  avgLoadW: 80,
  loadHours: 24,
  source: 'simulation',
  loadProfiles: []
};

const defaultSystem = () => ({
  id: uid(),
  name: 'Il mio impianto',
  ...DEFAULTS,
  updatedAt: new Date().toISOString()
});

function normalizeSystem(s) {
  const normalized = {
    ...defaultSystem(),
    ...(s || {}),
    id: s?.id || uid(),
    name: s?.name || 'Il mio impianto',
    updatedAt: s?.updatedAt || new Date().toISOString(),
    loadProfiles: Array.isArray(s?.loadProfiles) ? s.loadProfiles.map(p => LoadEngine.normalize(p)) : []
  };
  // In V5.0 `panels` indicava la potenza totale. Migriamo una sola volta
  // al nuovo significato: potenza nominale del singolo pannello.
  if (s && s.panelPowerMode !== 'per-panel') {
    const count = Math.max(1, Number(s.panelCount) || 1);
    normalized.panels = (Number(s.panels) || 0) / count;
    normalized.panelPowerMode = 'per-panel';
  }
  return normalized;
}

const installedWp = system =>
  Math.max(0, Number(system?.panels) || 0) *
  Math.max(0, Number(system?.panelCount) || 0);

let state = {
  systems: [],
  activeId: null,
  cloud: 20,
  temp: 25,
  hour: today.getHours() + today.getMinutes() / 60,
  weather: null,
  location: null,
  lastForecast: null
};

const active = () =>
  state.systems.find(s => s.id === state.activeId) ||
  state.systems[0] ||
  null;

function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2600);
}

function saveLocal() {
  Storage.write({ systems: state.systems, activeId: state.activeId });
}

function loadLocal() {
  const saved = Storage.read();

  if (saved?.systems?.length) {
    state.systems = saved.systems.map(normalizeSystem);
    state.activeId =
      state.activeId && state.systems.some(s => s.id === state.activeId)
        ? state.activeId
        : state.systems[0].id;
  } else {
    const legacyName =
      localStorage.getItem('vibe_camper_name') || 'Il mio impianto';
    const s = defaultSystem();
    s.name = legacyName;
    const legacyTotalWp = Number(localStorage.getItem('vibe_panel_wp')) || 400;
    s.panels = legacyTotalWp / Math.max(1, s.panelCount);
    s.batteryAh =
      Number(localStorage.getItem('vibe_batt_ah')) || s.batteryAh;
    s.powerStationWh =
      Number(
        localStorage.getItem('vibe_ps_wh') ||
          localStorage.getItem('vibe_ps_ah')
      ) || 0;
    s.tilt = Number(localStorage.getItem('vibe_panel_tilt')) || s.tilt;
    state.systems = [s];
    state.activeId = s.id;
    saveLocal();
  }

  state.location = LocationService.saved();
}

function showApp() {
  $('login-screen').classList.add('hidden');
  $('app-shell').classList.remove('hidden');
  $('profile-name').textContent = Storage.user() || 'Utente';
  $('avatar').textContent = (Storage.user() || 'U').slice(0, 1).toUpperCase();
  $('settings-user').textContent = Storage.user() || '—';
  $('welcome-title').textContent = `Bentornato, ${
    (Storage.user() || '').split(/[._-]/)[0] || 'di nuovo'
  }.`;

  loadLocal();
  renderAll();
  updateWeatherUI();

  if (state.location) refreshWeather(false, false);
  syncLegacy(false);
}

function showLogin() {
  $('login-screen').classList.remove('hidden');
  $('app-shell').classList.add('hidden');
}

async function syncLegacy(showMessage = true) {
  const username = Storage.user();
  if (!username) return;

  try {
    const cloud = await API.loadSystems(username);

    if (cloud.success && Array.isArray(cloud.data) && cloud.data.length) {
      state.systems = cloud.data.map(normalizeSystem);
      state.activeId = state.systems.some(s => s.id === state.activeId)
        ? state.activeId
        : state.systems[0].id;
      saveLocal();
      renderAll();
      $('connection-label').textContent = 'Google Sheets collegato';
      if (showMessage) toast('Impianti sincronizzati da Google Sheets');
      return;
    }

    const result = await API.loadLegacySystem(username);

    if (result.success && result.data) {
      const s = active();
      if (!s) return;
      s.name = result.data.nomeCamper || s.name;
      const legacyTotalWp = Number(result.data.lineaA) || installedWp(s);
      s.panels = legacyTotalWp / Math.max(1, Number(s.panelCount) || 1);
      s.panelPowerMode = 'per-panel';
      s.batteryAh = Number(result.data.batteriaAh) || s.batteryAh;
      s.powerStationWh =
        Number(result.data.powerStationWh) || s.powerStationWh;
      s.updatedAt = new Date().toISOString();
      saveLocal();
      renderAll();
      $('connection-label').textContent =
        'Google Sheets · compatibilità legacy';
      if (showMessage) toast('Dati legacy importati da Google Sheets');
    } else {
      $('connection-label').textContent = 'Locale · Sheets pronto';
    }
  } catch (e) {
    console.warn('Sync non riuscita', e);
    $('connection-label').textContent = 'Offline / locale';
    if (showMessage) toast('Sincronizzazione non riuscita: dati locali conservati');
  }
}

async function saveSystem(s) {
  s.updatedAt = new Date().toISOString();
  saveLocal();
  renderAll();

  try {
    let r = await API.saveSystem(Storage.user(), s);

    if (!r.success) {
      r = await API.saveLegacySystem(Storage.user(), s);
      if (r.success) {
        $('connection-label').textContent =
          'Google Sheets · compatibilità legacy';
        toast('Impianto attivo sincronizzato (legacy: un solo impianto)');
        return;
      }
    }

    if (r.success) {
      $('connection-label').textContent = 'Google Sheets collegato';
      toast('Impianto salvato e sincronizzato');
    } else {
      toast('Salvato in locale; backend da aggiornare');
    }
  } catch (e) {
    console.warn(e);
    toast('Salvato in locale. Aggiorna il backend per sincronizzare.');
  }
}

function switchView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  $(`view-${name}`).classList.add('active');

  document.querySelectorAll('.nav-item').forEach(b =>
    b.classList.toggle('active', b.dataset.view === name)
  );

  const titles = {
    overview: ['ENERGY OVERVIEW', 'Panoramica'],
    systems: ['SYSTEM MANAGER', 'I miei impianti'],
    analytics: ['ENERGY ANALYTICS', 'Produzione'],
    simulator: ['SOLAR LAB', 'Simulatore'],
    control: ['ENERGY INTELLIGENCE', 'Energy Intelligence'],
    settings: ['PREFERENCES', 'Configurazione']
  };

  $('page-kicker').textContent = titles[name][0];
  $('page-title').textContent = titles[name][1];

  if (name === 'simulator') updateSimulator();
  if (name === 'control') renderControlCenter();
}

function buildForecast() {
  const s = active();
  if (!s) return null;
  return Forecast.build(s, state.weather, state.location, new Date());
}

function drawChart(series, wp, loadW) {
  const svg = $('day-chart');
  if (!svg || !series?.length) return;

  const max = Math.max(wp, ...series.map(p => p.power), 1);
  const denom = Math.max(1, series.length - 1);

  const points = series.map((p, i) => [
    (i / denom) * 760,
    210 - (p.power / max) * 190
  ]);

  const loadValue = Math.min(loadW, max);
  const load = series.map((_, i) => [
    (i / denom) * 760,
    210 - (loadValue / max) * 190
  ]);

  const path = pts =>
    pts
      .map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
      .join(' ');

  const area = `${path(points)} L760,210 L0,210 Z`;

  svg.innerHTML = `
    <defs>
      <linearGradient id="solarFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f5bd55" stop-opacity=".32"/>
        <stop offset="1" stop-color="#f5bd55" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="${area}" fill="url(#solarFill)"/>
    <path d="${path(points)}" fill="none" stroke="#f5bd55" stroke-width="3" stroke-linecap="round"/>
    <path d="${path(load)}" fill="none" stroke="#5bc6e8" stroke-width="2" stroke-dasharray="5 6" opacity=".8"/>
  `;
}

function forecastLoadSeries(series, profiles, offsetSeconds = 0, fallbackW = 0) {
  return series.map(item => {
    const shifted = new Date(new Date(item.time).getTime() + offsetSeconds * 1000);
    const activeW = profiles.length ? LoadEngine.wattsAt(profiles, shifted) : fallbackW;
    return { ...item, load: activeW, loadWh: activeW * Math.max(0, Number(item.durationHours) || 1) };
  });
}

function renderLoadPlanner(s) {
  const profiles = Array.isArray(s.loadProfiles) ? s.loadProfiles : [];
  const host = $('load-list');
  if (!host) return;
  host.innerHTML = profiles.length ? profiles.map(p => {
    const start = `${String(Math.floor(p.startHour)).padStart(2,'0')}:${String(Math.round((p.startHour % 1) * 60)).padStart(2,'0')}`;
    const end = `${String(Math.floor(p.endHour)).padStart(2,'0')}:${String(Math.round((p.endHour % 1) * 60)).padStart(2,'0')}`;
    return `<div class="load-item"><div><b>${escapeHtml(p.name)}</b><small>${fmt(p.powerW)} W · ${start}–${end}</small></div><button class="mini-action danger" data-remove-load="${escapeHtml(p.id)}" aria-label="Rimuovi ${escapeHtml(p.name)}">Rimuovi</button></div>`;
  }).join('') : '<p class="muted">Nessun carico programmato. Verrà usato il consumo medio configurato nell’impianto.</p>';
  const summary = LoadEngine.summary(profiles);
  $('load-daily').textContent = profiles.length ? `${(summary.averageDailyWh / 1000).toFixed(2)} kWh/giorno (media settimanale)` : `${(Number(s.avgLoadW || 0) * Number(s.loadHours || 0) / 1000).toFixed(2)} kWh/giorno (stima semplice)`;
  $('load-peak').textContent = `${fmt(summary.peakW)} W`;
}

function renderHorizon(s, forecast) {
  const now = Date.now();
  const offset = Number(forecast.utcOffsetSeconds) || 0;
  const horizon = (forecast.series || []).filter(p => new Date(p.time).getTime() >= now - 30 * 60000).slice(0, 72);
  const fallbackW = s.loadProfiles?.length ? 0 : (Number(s.avgLoadW) || 0) * (Number(s.loadHours) || 0) / 24;
  const withLoads = forecastLoadSeries(horizon, s.loadProfiles || [], offset, fallbackW);
  const balance = EnergyEngine.balance(s, withLoads, { loadWhPerHour: fallbackW, loadW: fallbackW });
  $('horizon-production').textContent = `${(balance.totalProduction / 1000).toFixed(2)} kWh`;
  $('horizon-load').textContent = `${(balance.totalLoad / 1000).toFixed(2)} kWh`;
  $('horizon-deficit').textContent = `${(balance.totalDeficit / 1000).toFixed(2)} kWh`;
  $('horizon-soc').textContent = s.batteryAh > 0 ? `${fmt(balance.finalSoc)}%` : 'N/D';
  $('horizon-source').textContent = forecast.source === 'forecast' ? 'METEO · PREVISIONE' : 'SIMULAZIONE';
  $('horizon-note').textContent = horizon.length
    ? `Orizzonte di ${horizon.length} intervalli orari. ${forecast.source === 'forecast' ? 'Produzione da previsione Open-Meteo.' : 'Meteo non disponibile: produzione simulata, non misurata.'} I consumi derivano dai profili programmati o dal consumo medio configurato.`
    : 'Dati orari non disponibili per costruire la previsione a 72 ore.';
}

function renderAll() {
  const s = active();
  if (!s) return;

  const forecast = buildForecast();
  state.lastForecast = forecast;

  const battery = BatteryEngine.summary(s, Number(s.avgLoadW) || 0);
  const dailyLoadWh =
    num(s.avgLoadW, 80) * num(s.loadHours, 24);

  const balance = EnergyEngine.balance(s, forecast.todaySeries, {
    loadWhPerHour: dailyLoadWh / 24,
    loadW: Number(s.avgLoadW) || 0
  });

  const currentPower = forecast.current?.power || 0;
  const dailyWh = forecast.dailyWh || 0;
  const wp = installedWp(s);

  $('today-label').textContent = today.toLocaleDateString('it-IT', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  $('current-power').textContent = fmt(currentPower);
  $('installed-power').textContent = `${fmt(wp)} Wp`;
  $('efficiency').textContent = `${Math.round(
    (currentPower / Math.max(1, wp)) * 100
  )}%`;
  $('power-track-fill').style.width = `${Math.min(
    100,
    (currentPower / Math.max(1, wp)) * 100
  )}%`;

  $('energy-today').textContent = (dailyWh / 1000)
    .toFixed(2)
    .replace('.', ',');
  $('battery-soc').textContent = fmt(s.soc);
  $('soc-fill').style.width = `${Math.min(100, Number(s.soc) || 0)}%`;
  $('battery-capacity').textContent = `${fmt(battery.capacityWh)} Wh`;

  $('chart-total').textContent = `${(dailyWh / 1000).toFixed(2)} kWh oggi`;
  $('chart-source-label').textContent =
    forecast.source === 'forecast' ? 'previsione meteo' : 'simulazione';

  $('source-pill').innerHTML = `<i></i> ${
    forecast.source === 'forecast'
      ? 'PREVISIONE METEO'
      : s.source === 'manual'
      ? 'DATI MANUALI'
      : 'SIMULAZIONE'
  }`;

  drawChart(
    forecast.todaySeries,
    wp,
    Number(s.avgLoadW) || 80
  );

  $('active-system-name').textContent = s.name;
  $('spec-panels').textContent = `${fmt(wp)} Wp`;
  $('spec-battery').textContent = `${fmt(s.batteryAh)} Ah`;
  $('spec-ps').textContent = `${fmt(s.powerStationWh)} Wh`;

  $('analytics-day').textContent = (dailyWh / 1000)
    .toFixed(2)
    .replace('.', ',');
  $('analytics-average').textContent = fmt(dailyWh / 13);
  $('analytics-stored').textContent = fmt(battery.storedWh);

  $('balance-production').textContent = `${(
    balance.totalProduction / 1000
  ).toFixed(2)} kWh`;
  $('balance-load').textContent = `${(balance.totalLoad / 1000).toFixed(
    2
  )} kWh`;
  $('balance-stored').textContent = `${fmt(battery.remainingUsableWh)} Wh`;
  $('balance-autonomy').textContent = `${fmt(battery.autonomyH)} h`;
  $('balance-deficit').textContent = `${fmt(balance.totalDeficit)} Wh`;
  $('balance-surplus').textContent = `${fmt(balance.totalSurplus)} Wh`;
  $('balance-source').textContent =
    forecast.source === 'forecast' ? 'PREVISIONE' : 'SIMULAZIONE';

  renderBars(forecast.todaySeries);
  renderLoadPlanner(s);
  renderHorizon(s, forecast);
  renderControlCenter();
  renderSystems();
  updateSimulator();
  updateWeatherUI();
}

function controlSeries() {
  const forecast = state.lastForecast || buildForecast();
  const now = Date.now();
  const series = (forecast?.series || []).filter(p => new Date(p.time).getTime() >= now - 30 * 60000).slice(0, 72);
  return series.length ? series : (forecast?.todaySeries || []);
}

function renderControlCenter() {
  if (!$('control-scenario')) return;
  const s = active();
  if (!s) return;
  const series = controlSeries();
  const scenario = $('control-scenario').value || 'base';
  const options = {
    tariff: Number($('control-tariff').value || localStorage.getItem('vibe_tariff') || 0.30),
    exportTariff: Number($('control-export').value || localStorage.getItem('vibe_export_tariff') || 0.08),
    co2: Number($('control-co2').value || localStorage.getItem('vibe_co2_factor') || 0.23)
  };
  const result = ControlCenter.simulate(s, series, { scenario });
  const economics = ControlCenter.economics(result, options);
  const alerts = ControlCenter.alerts(result, s);
  const money = n => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(n);
  $('ctl-pv').textContent = `${(result.pvWh / 1000).toFixed(2)} kWh`;
  $('ctl-coverage').textContent = `${Math.round(result.loadWh ? result.servedWh / result.loadWh * 100 : 100)}%`;
  $('ctl-soc').textContent = result.finalSoc === null ? 'N/D' : `${Math.round(result.finalSoc)}%`;
  $('ctl-value').textContent = money(economics.totalEuro);
  $('flow-pv').textContent = `${(result.pvWh / 1000).toFixed(2)} kWh`;
  $('flow-load').textContent = `${(result.loadWh / 1000).toFixed(2)} kWh`;
  $('flow-battery').textContent = result.capacityWh ? `${Math.round(result.finalSoc)}% SoC` : 'Non configurata';
  $('flow-unserved').textContent = `${(result.unservedWh / 1000).toFixed(2)} kWh`;
  $('flow-curtailed').textContent = `${(result.curtailedWh / 1000).toFixed(2)} kWh`;
  $('impact-avoided').textContent = money(economics.avoidedEuro);
  $('impact-export').textContent = money(economics.exportEuro);
  $('impact-co2').textContent = `${economics.avoidedCo2Kg.toFixed(2)} kg`;
  $('impact-autonomy').textContent = result.autonomyHours === null ? 'N/D' : `${result.autonomyHours.toFixed(1)} h`;
  $('control-alerts').innerHTML = alerts.map(a => `<div class="control-alert ${a.level}"><div><b>${escapeHtml(a.title)}</b><span>${escapeHtml(a.detail)}</span></div></div>`).join('');
  $('control-source').innerHTML = `<i></i> ${state.lastForecast?.source === 'forecast' ? 'PREVISIONE METEO' : 'SIMULAZIONE'}`;
  const chart = $('control-chart');
  if (chart && result.rows.length) {
    const maxW = Math.max(1, ...result.rows.map(r => Math.max(r.pvWh, r.loadWh) / Math.max(0.01, series[r.index]?.durationHours || 1)));
    const x = i => result.rows.length < 2 ? 450 : i / (result.rows.length - 1) * 880 + 10;
    const y = w => 205 - Math.min(1, w / maxW) * 180;
    const pathFor = fn => result.rows.map((r,i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${fn(r,i).toFixed(1)}`).join(' ');
    const pvPath = pathFor((r,i) => y(r.pvWh / Math.max(0.01, series[i]?.durationHours || 1)));
    const loadPath = pathFor((r,i) => y(r.loadWh / Math.max(0.01, series[i]?.durationHours || 1)));
    const socPath = pathFor(r => r.soc == null ? 205 : 205 - r.soc * 1.8);
    const grid = [25,70,115,160,205].map(v => `<line x1="10" y1="${v}" x2="890" y2="${v}" stroke="#34465e" stroke-dasharray="3 6"/>`).join('');
    chart.innerHTML = `${grid}<path d="${pvPath}" fill="none" stroke="#f6b94b" stroke-width="3" stroke-linecap="round"/><path d="${loadPath}" fill="none" stroke="#5bc6e8" stroke-width="2.5" stroke-dasharray="6 5"/><path d="${socPath}" fill="none" stroke="#55d6a1" stroke-width="2" stroke-linecap="round"/>`;
  }
  const scenarios = [
    ['Risparmio', 'economy'], ['Bilanciato', 'base'], ['Intensivo', 'intensive']
  ].map(([label, key]) => {
    const r = ControlCenter.simulate(s, series, { scenario: key });
    const coverage = r.loadWh ? r.servedWh / r.loadWh * 100 : 100;
    return { label, coverage, soc: r.finalSoc, deficit: r.unservedWh };
  });
  $('scenario-compare').innerHTML = scenarios.map(r => `<div class="scenario-row"><span>${r.label}</span><div class="scenario-track"><i style="width:${Math.max(0, Math.min(100, r.coverage))}%"></i></div><b>${Math.round(r.coverage)}%</b></div>`).join('');
  $('control-updated').textContent = `${series.length} intervalli · ${state.lastForecast?.source === 'forecast' ? 'previsione meteo' : 'simulazione'} · aggiornato ${new Date().toLocaleTimeString('it-IT', {hour:'2-digit',minute:'2-digit'})}`;
  window.__vibeControlResult = { result, economics, series, scenario };
}

function downloadBlob(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderBars(series) {
  const host = $('hourly-bars');
  if (!host || !series?.length) return;

  const max = Math.max(...series.map(p => p.power), 1);

  host.innerHTML = series
    .filter(p => p.hour >= 5 && p.hour <= 21)
    .map(
      p => `
      <div class="hour-bar" title="${p.hour}:00 · ${fmt(p.power)} W">
        <i style="height:${Math.max(1, (p.power / max) * 100)}%"></i>
        <span>${p.hour % 2 === 0 ? String(p.hour).padStart(2, '0') : ''}</span>
      </div>`
    )
    .join('');
}

function renderSystems() {
  const host = $('systems-list');
  if (!host) return;

  host.innerHTML = state.systems
    .map(
      s => `
    <article class="system-card ${
      s.id === state.activeId ? 'selected' : ''
    }" data-id="${s.id}">
      <div class="system-card-top">
        <span class="subtle-tag">${
          s.source === 'manual' ? 'MANUALE' : 'SIMULAZIONE'
        }</span>
        <span class="muted">${s.id === state.activeId ? '● ATTIVO' : '○'}</span>
      </div>
      <h3>${escapeHtml(s.name)}</h3>
      <p>Ultima modifica: ${new Date(
        s.updatedAt || Date.now()
      ).toLocaleDateString('it-IT')}</p>
      <div class="system-card-stats">
        <div><span>POTENZA FV</span><b>${fmt(installedWp(s))} Wp</b></div>
        <div><span>BATTERIA</span><b>${fmt(s.batteryAh)} Ah</b></div>
        <div><span>ACCUMULO PS</span><b>${fmt(s.powerStationWh)} Wh</b></div>
      </div>
      <div class="system-card-actions">
        <button class="mini-action" data-action="activate" data-id="${s.id}">Apri impianto</button>
        <button class="mini-action" data-action="edit" data-id="${s.id}">Modifica</button>
        ${
          state.systems.length > 1
            ? `<button class="mini-action danger" data-action="delete" data-id="${s.id}">Elimina</button>`
            : ''
        }
      </div>
    </article>`
    )
    .join('');
}

function escapeHtml(str) {
  return String(str).replace(
    /[&<>"']/g,
    c =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c])
  );
}

function openEditor(s = null) {
  $('system-editor').classList.add('open');
  $('editor-title').textContent = s ? 'Modifica impianto' : 'Nuovo impianto';
  $('system-id').value = s?.id || '';
  $('system-name').value = s?.name || '';
  $('system-panels').value = s?.panels ?? 200;
  $('system-panel-count').value = s?.panelCount ?? 2;
  $('system-battery').value = s?.batteryAh ?? 100;
  $('system-voltage').value = s?.voltage ?? 12;
  $('system-ps').value = s?.powerStationWh ?? 0;
  $('system-ps-soc').value = Number.isFinite(Number(s?.powerStationSoc)) && s?.powerStationSoc !== null ? s.powerStationSoc : '';
  $('system-tilt').value = s?.tilt ?? 30;
  $('system-azimuth').value = s?.azimuth ?? 180;
  $('system-soc').value = s?.soc ?? 65;
  $('system-dod').value = s?.dod ?? 80;
  $('system-charge-eff').value = s?.chargeEff ?? 95;
  $('system-discharge-eff').value = s?.dischargeEff ?? 95;
  $('system-max-charge').value = s?.maxChargeW ?? 0;
  $('system-max-discharge').value = s?.maxDischargeW ?? 0;
  $('system-losses').value = ((s?.losses ?? 0.14) * 100).toFixed(1);
  $('system-temp-coeff').value = ((s?.tempCoeff ?? -0.004) * 100).toFixed(2);
  $('system-noct').value = s?.noct ?? 45;
  $('system-avg-load').value = s?.avgLoadW ?? 80;
  $('system-load-hours').value = s?.loadHours ?? 24;
  $('system-source').value = s?.source || 'simulation';

  $('system-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function closeEditor() {
  $('system-editor').classList.remove('open');
}

function updateSimulator() {
  if (!$('sim-time')) return;

  const hour = Number($('sim-time').value);
  const cloud = Number($('sim-cloud').value);
  const tilt = Number($('sim-tilt').value);
  const temp = Number($('sim-temp').value);
  const s = active() || defaultSystem();

  const power = SolarEngine.power({
    wp: installedWp(s),
    hour,
    cloud,
    tilt,
    temp,
    losses: Number(s.losses) || 0.14,
    tempCoeff: Number(s.tempCoeff) || -0.004
  });

  $('sim-time-out').textContent = `${String(Math.floor(hour)).padStart(
    2,
    '0'
  )}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`;
  $('sim-cloud-out').textContent = `${cloud}%`;
  $('sim-tilt-out').textContent = `${tilt}°`;
  $('sim-temp-out').textContent = `${temp} °C`;
  $('sim-power').textContent = fmt(power);
  $('sim-installed').textContent = `${fmt(installedWp(s))} Wp`;
  $('sim-weather-factor').textContent = `${Math.round(
    (1 - cloud * 0.0075) * 100
  )}%`;
  $('sim-system-loss').textContent = `${Math.round(
    (1 - (Number(s.losses) || 0.14)) * 100
  )}%`;
  $('sim-gauge').style.background = `conic-gradient(var(--amber) ${Math.min(
    360,
    (power / Math.max(1, installedWp(s))) * 360
  )}deg,#293b52 0deg)`;
  $('sim-condition').textContent =
    power > installedWp(s) * 0.55
      ? 'Condizioni favorevoli'
      : power > installedWp(s) * 0.15
      ? 'Produzione moderata'
      : 'Produzione ridotta';
  $('sim-explanation').textContent = `Alle ${$(
    'sim-time-out'
  ).textContent}, con ${cloud}% di copertura nuvolosa e pannelli inclinati a ${tilt}°, la potenza stimata è ${fmt(
    power
  )} W.`;
}

function updateWeatherUI() {
  const loc = state.location;
  const w = state.weather;

  $('weather-location').textContent = loc?.label || 'Posizione non impostata';
  $('weather-coords').textContent = loc
    ? `${Number(loc.lat).toFixed(4)}, ${Number(loc.lon).toFixed(4)}`
    : '—';

  if (w?.current) {
    $('weather-temp').textContent = `${Math.round(
      w.current.temperature_2m
    )}°`;
    $('weather-desc').textContent = 'Condizioni attuali · Open-Meteo';
    $('weather-cloud').textContent = `${w.current.cloud_cover}%`;
    $('weather-wind').textContent = `${w.current.wind_speed_10m} km/h`;
    $('weather-rad').textContent = `${
      w.current.shortwave_radiation ??
      w.current.direct_normal_irradiance ??
      '—'
    } W/m²`;
    $('weather-updated').textContent = `Aggiornato ${new Date(
      w.fetchedAt
    ).toLocaleString('it-IT')}`;
  } else {
    $('weather-temp').textContent = '—°';
    $('weather-desc').textContent = 'Dati meteo non caricati';
    $('weather-cloud').textContent = '—';
    $('weather-wind').textContent = '—';
    $('weather-rad').textContent = '—';
    $('weather-updated').textContent = 'Meteo non caricato';
  }
}

async function refreshWeather(showToast = true, force = false) {
  if (!state.location) {
    if (showToast) toast('Imposta prima una località');
    return;
  }

  const btn = $('weather-btn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Aggiorno…';
  }

  try {
    const w = await Weather.forecast(
      state.location.lat,
      state.location.lon,
      { force }
    );

    state.weather = w;
    state.cloud = num(w.current?.cloud_cover, state.cloud);
    state.temp = num(w.current?.temperature_2m, state.temp);

    renderAll();
    if (showToast) toast('Meteo aggiornato');
  } catch (e) {
    console.warn(e);
    if (showToast) toast('Meteo non disponibile: uso simulazione');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Aggiorna meteo →';
    }
  }
}

async function useGps() {
  try {
    toast('Rilevamento posizione…');
    const loc = await LocationService.gps();
    LocationService.save(loc);
    state.location = loc;
    renderAll();
    await refreshWeather(true, true);
  } catch (e) {
    toast(e.message || 'Posizione non disponibile');
  }
}

async function searchLocation() {
  const q = $('location-query').value.trim();
  if (!q) {
    toast('Inserisci una località');
    return;
  }

  const btn = $('location-search-btn');
  if (btn) btn.disabled = true;

  try {
    const loc = await LocationService.search(q);
    LocationService.save(loc);
    state.location = loc;
    $('manual-location-form').classList.add('hidden');
    renderAll();
    await refreshWeather(true, true);
  } catch (e) {
    toast(e.message || 'Località non trovata');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function bind() {
  ['control-scenario','control-tariff','control-export','control-co2'].forEach(id => {
    $(id)?.addEventListener('change', () => {
      if (id === 'control-tariff') localStorage.setItem('vibe_tariff', $('control-tariff').value);
      if (id === 'control-export') localStorage.setItem('vibe_export_tariff', $('control-export').value);
      if (id === 'control-co2') localStorage.setItem('vibe_co2_factor', $('control-co2').value);
      renderControlCenter();
    });
  });
  $('control-recalc')?.addEventListener('click', renderControlCenter);
  $('control-export-csv')?.addEventListener('click', () => {
    const data = window.__vibeControlResult;
    if (!data) return toast('Nessuna simulazione disponibile');
    const rows = [['timestamp','pv_Wh','load_Wh','direct_Wh','battery_charge_Wh','battery_output_Wh','unserved_Wh','curtailed_Wh','soc_percent'], ...data.result.rows.map(r => [r.time,r.pvWh,r.loadWh,r.directWh,r.chargeInputWh,r.batteryOutWh,r.unservedWh,r.curtailedWh,r.soc ?? ''])];
    const csv = rows.map(row => row.map(v => `"${String(v ?? '').replaceAll('"','""')}"`).join(';')).join('\n');
    downloadBlob('vibe-solar-simulazione.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
  });
  $('control-export-json')?.addEventListener('click', () => {
    const payload = { app:'Vibe Solar', version:'5.4.0', exportedAt:new Date().toISOString(), activeId:state.activeId, systems:state.systems, location:state.location, tariffs:{buy:$('control-tariff').value,export:$('control-export').value,co2:$('control-co2').value} };
    downloadBlob('vibe-solar-backup.json', JSON.stringify(payload,null,2), 'application/json');
  });
  $('load-form').addEventListener('submit', async e => {
    e.preventDefault();
    const s = active(); if (!s) return;
    const [sh, sm] = $('load-start').value.split(':').map(Number);
    const [eh, em] = $('load-end').value.split(':').map(Number);
    const profile = LoadEngine.normalize({ id: uid(), name: $('load-name').value, powerW: num($('load-power').value, 0), startHour: sh + sm / 60, endHour: eh + em / 60, days: [0,1,2,3,4,5,6], enabled: true });
    if (!profile.name || profile.powerW <= 0 || profile.startHour === profile.endHour) { toast('Controlla nome, potenza e orari del carico'); return; }
    s.loadProfiles = [...(s.loadProfiles || []), profile];
    $('load-name').value = ''; await saveSystem(s);
  });
  $('load-list').addEventListener('click', async e => {
    const btn = e.target.closest('[data-remove-load]'); if (!btn) return;
    const s = active(); if (!s) return;
    s.loadProfiles = (s.loadProfiles || []).filter(p => p.id !== btn.dataset.removeLoad);
    await saveSystem(s);
  });
  $('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('login-btn');
    btn.disabled = true;
    btn.textContent = 'Verifica in corso…';
    $('login-error').textContent = '';

    try {
      await Auth.login(
        $('username').value.trim(),
        $('password').value,
        $('remember').checked
      );
      showApp();
    } catch (err) {
      $('login-error').textContent = err.message;
    } finally {
      btn.disabled = false;
      btn.innerHTML = 'Accedi <span>→</span>';
    }
  });

  $('logout-btn').addEventListener('click', () => {
    if (confirm('Vuoi uscire da Vibe Solar?')) Auth.logout();
  });

  document.querySelectorAll('.nav-item').forEach(b =>
    b.addEventListener('click', () => switchView(b.dataset.view))
  );

  document.querySelectorAll('[data-goto]').forEach(b =>
    b.addEventListener('click', () => switchView(b.dataset.goto))
  );

  $('add-system-btn').addEventListener('click', () => openEditor());
  $('close-editor').addEventListener('click', closeEditor);
  $('cancel-editor').addEventListener('click', closeEditor);

  $('system-form').addEventListener('submit', async e => {
    e.preventDefault();

    const id = $('system-id').value || uid();

    const s = {
      id,
      name: $('system-name').value.trim(),
      panels: num($('system-panels').value, 0), // Wp per singolo pannello
      panelCount: num($('system-panel-count').value, 0),
      panelPowerMode: 'per-panel',
      batteryAh: num($('system-battery').value, 0),
      voltage: num($('system-voltage').value, 12),
      powerStationWh: num($('system-ps').value, 0),
      powerStationSoc: $('system-ps-soc').value.trim() === '' ? null : Math.min(100, Math.max(0, num($('system-ps-soc').value, 0))),
      tilt: num($('system-tilt').value, 30),
      azimuth: num($('system-azimuth').value, 180),
      soc: num($('system-soc').value, 0),
      dod: num($('system-dod').value, 80),
      chargeEff: num($('system-charge-eff').value, 95),
      dischargeEff: num($('system-discharge-eff').value, 95),
      maxChargeW: num($('system-max-charge').value, 0),
      maxDischargeW: num($('system-max-discharge').value, 0),
      losses: num($('system-losses').value, 14) / 100,
      tempCoeff: num($('system-temp-coeff').value, -0.4) / 100,
      noct: num($('system-noct').value, 45),
      avgLoadW: num($('system-avg-load').value, 80),
      loadHours: num($('system-load-hours').value, 24),
      source: $('system-source').value,
      updatedAt: new Date().toISOString()
    };

    if (
      !s.name ||
      Object.values(s).some(
        v => typeof v === 'number' && !Number.isFinite(v)
      )
    ) {
      toast('Controlla i valori inseriti');
      return;
    }

    const i = state.systems.findIndex(x => x.id === id);
    if (i >= 0) state.systems[i] = s;
    else state.systems.push(s);

    state.activeId = id;
    closeEditor();
    await saveSystem(s);
  });

  $('systems-list').addEventListener('click', async e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;

    const s = state.systems.find(x => x.id === btn.dataset.id);
    if (!s) return;

    if (btn.dataset.action === 'activate') {
      state.activeId = s.id;
      saveLocal();
      renderAll();
      toast(`Impianto attivo: ${s.name}`);
    }

    if (btn.dataset.action === 'edit') openEditor(s);

    if (
      btn.dataset.action === 'delete' &&
      confirm(`Eliminare "${s.name}"?`)
    ) {
      state.systems = state.systems.filter(x => x.id !== s.id);
      if (state.activeId === s.id) state.activeId = state.systems[0].id;
      saveLocal();
      renderAll();
      toast('Impianto eliminato');
    }
  });

  $('refresh-btn').addEventListener('click', () => {
    syncLegacy(true);
    refreshWeather(true, true);
  });

  $('sync-btn').addEventListener('click', () => syncLegacy(true));
  $('weather-btn').addEventListener('click', () => refreshWeather(true, true));
  $('geo-btn').addEventListener('click', useGps);

  $('manual-location-btn').addEventListener('click', () => {
    $('manual-location-form').classList.toggle('hidden');
  });

  $('location-search-btn').addEventListener('click', searchLocation);

  $('location-query').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchLocation();
    }
  });

  ['sim-time', 'sim-cloud', 'sim-tilt', 'sim-temp'].forEach(id =>
    $(id).addEventListener('input', updateSimulator)
  );

  $('sim-reset').addEventListener('click', () => {
    $('sim-time').value = 12;
    $('sim-cloud').value = 20;
    $('sim-tilt').value = active()?.tilt || 30;
    $('sim-temp').value = 25;
    updateSimulator();
  });
}

function registerSW() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(e =>
      console.warn('SW', e)
    );
  }
}

function init() {
  if ($('control-tariff')) $('control-tariff').value = localStorage.getItem('vibe_tariff') || '0.30';
  if ($('control-export')) $('control-export').value = localStorage.getItem('vibe_export_tariff') || '0.08';
  if ($('control-co2')) $('control-co2').value = localStorage.getItem('vibe_co2_factor') || '0.23';
  bind();

  if (Storage.authenticated() && Storage.user()) {
    showApp();
  } else {
    showLogin();
  }

  registerSW();
}

init();
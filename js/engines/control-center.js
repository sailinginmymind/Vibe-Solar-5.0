import { BatteryEngine } from './battery.js';
import { LoadEngine } from './loads.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));

/** Deterministic hourly dispatch model. All energy values are Wh per interval. */
export const ControlCenter = {
  simulate(system, series, options = {}) {
    const scenario = options.scenario || 'base';
    const loadFactor = scenario === 'economy' ? 0.75 : scenario === 'intensive' ? 1.3 : 1;
    const profiles = Array.isArray(system.loadProfiles) ? system.loadProfiles : [];
    const fallbackW = profiles.length ? 0 : Math.max(0, Number(system.avgLoadW) || 0) * clamp(system.loadHours, 0, 24) / 24;
    const serviceCapacity = Math.max(0, (Number(system.batteryAh) || 0) * (Number(system.voltage) || 12));
    const psCapacity = Number.isFinite(Number(system.powerStationSoc)) && system.powerStationSoc !== null && Number(system.powerStationWh) > 0 ? Number(system.powerStationWh) : 0;
    const capacity = serviceCapacity + psCapacity;
    const minSoc = 1 - clamp(system.dod ?? 80, 0, 100) / 100;
    const chargeEff = clamp(system.chargeEff ?? 95, 1, 100) / 100;
    const dischargeEff = clamp(system.dischargeEff ?? 95, 1, 100) / 100;
    const maxCharge = Number(system.maxChargeW) > 0 ? Number(system.maxChargeW) : Infinity;
    const maxDischarge = Number(system.maxDischargeW) > 0 ? Number(system.maxDischargeW) : Infinity;
    let stored = serviceCapacity * clamp(system.soc ?? 0, 0, 100) / 100 + psCapacity * clamp(system.powerStationSoc ?? 0, 0, 100) / 100;
    const minStored = capacity * minSoc;
    let pvWh = 0, loadWh = 0, servedWh = 0, unservedWh = 0, chargeWh = 0, dischargeWh = 0, curtailedWh = 0, gridWh = 0;
    const rows = (series || []).map((p, index) => {
      const date = new Date(p.time);
      const duration = clamp(p.durationHours ?? 1, 0.01, 24);
      const profileW = profiles.length ? LoadEngine.wattsAt(profiles, date) : fallbackW;
      const demand = Math.max(0, (Number(p.load) >= 0 ? Number(p.load) : profileW) * duration * loadFactor);
      const production = Math.max(0, Number(p.power) || 0) * duration;
      const direct = Math.min(production, demand);
      let surplus = production - direct;
      let deficit = demand - direct;
      const room = Math.max(0, capacity - stored);
      const acceptedInput = Math.min(surplus, maxCharge * duration, room / Math.max(chargeEff, 0.01));
      const storedGain = acceptedInput * chargeEff;
      stored += storedGain;
      chargeWh += acceptedInput;
      surplus -= acceptedInput;
      curtailedWh += surplus;
      const deliverable = Math.min(Math.max(0, stored - minStored) * dischargeEff, maxDischarge * duration);
      const delivered = Math.min(deficit, deliverable);
      const removed = delivered / Math.max(dischargeEff, 0.01);
      stored -= removed;
      dischargeWh += delivered;
      deficit -= delivered;
      const served = demand - deficit;
      pvWh += production; loadWh += demand; servedWh += served; unservedWh += deficit;
      gridWh += deficit;
      return { index, time: p.time, pvWh: production, loadWh: demand, directWh: direct, chargeInputWh: acceptedInput, batteryOutWh: delivered, unservedWh: deficit, curtailedWh: surplus, soc: capacity ? stored / capacity * 100 : null };
    });
    const usable = Math.max(0, stored - minStored) * dischargeEff;
    const avgLoad = loadWh / Math.max(1, rows.reduce((a, r) => a + 1, 0));
    return {
      rows, scenario, pvWh, loadWh, servedWh, unservedWh, chargeWh, dischargeWh, curtailedWh, gridWh,
      selfConsumption: pvWh ? clamp((pvWh - curtailedWh) / pvWh * 100, 0, 100) : 0,
      solarCoverage: loadWh ? clamp((servedWh - dischargeWh) / loadWh * 100, 0, 100) : 0,
      finalSoc: capacity ? stored / capacity * 100 : null,
      usableBatteryWh: usable,
      autonomyHours: avgLoad > 0 ? usable / avgLoad : null,
      capacityWh: capacity,
      initialSoc: clamp(system.soc ?? 0, 0, 100)
    };
  },
  economics(result, options = {}) {
    const tariff = clamp(options.tariff ?? 0.30, 0, 5);
    const exportTariff = clamp(options.exportTariff ?? 0.08, 0, 5);
    const co2 = clamp(options.co2 ?? 0.23, 0, 2);
    const days = Math.max(1, (result.rows?.length || 24) / 24);
    const selfUsed = Math.max(0, result.pvWh - result.curtailedWh);
    const avoided = selfUsed / 1000 * tariff;
    const exported = result.curtailedWh / 1000 * exportTariff;
    return { tariff, exportTariff, co2Factor: co2, avoidedEuro: avoided, exportEuro: exported, totalEuro: avoided + exported, dailyEuro: (avoided + exported) / days, avoidedCo2Kg: selfUsed / 1000 * co2, days };
  },
  alerts(result, system) {
    const alerts = [];
    if (!result.capacityWh) alerts.push({ level: 'info', title: 'Accumulo non configurato', detail: 'Inserisci capacità e tensione della batteria per simulare l’autonomia.' });
    if (Number(system.powerStationWh) > 0 && (system.powerStationSoc === null || !Number.isFinite(Number(system.powerStationSoc)))) alerts.push({ level: 'info', title: 'Power station esclusa dal dispatch', detail: 'Inserisci il suo stato di carica per includerla nel modello. Non viene presunta piena.' });
    if (result.unservedWh > 20) alerts.push({ level: 'danger', title: 'Rischio di energia non servita', detail: `${(result.unservedWh / 1000).toFixed(2)} kWh di carico non coperti nell’orizzonte simulato.` });
    if (result.finalSoc !== null && result.finalSoc < 25) alerts.push({ level: 'warning', title: 'Riserva batteria bassa', detail: `Lo stato di carica previsto termina al ${Math.round(result.finalSoc)}%.` });
    if (result.curtailedWh > 250) alerts.push({ level: 'info', title: 'Surplus fotovoltaico', detail: `${(result.curtailedWh / 1000).toFixed(2)} kWh potenzialmente non utilizzati: valuta carichi flessibili.` });
    if (!alerts.length) alerts.push({ level: 'good', title: 'Bilancio sotto controllo', detail: 'Nessuna criticità rilevata nei dati disponibili.' });
    return alerts;
  }
};

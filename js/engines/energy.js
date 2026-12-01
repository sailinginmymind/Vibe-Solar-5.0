import { BatteryEngine } from './battery.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const n = (v, d) => Number.isFinite(Number(v)) ? Number(v) : d;

function makeStore(capacityWh, soc, dod, chargeEff, dischargeEff, maxChargeW, maxDischargeW) {
  const capacity = Math.max(0, capacityWh);
  const stateOfCharge = clamp(soc, 0, 100);
  const minWh = capacity * (1 - clamp(dod, 0, 1));
  return {
    capacity, energy: capacity * stateOfCharge / 100, minWh,
    chargeEff: clamp(chargeEff, 0.1, 1),
    dischargeEff: clamp(dischargeEff, 0.1, 1),
    maxChargeW: Math.max(0, maxChargeW),
    maxDischargeW: Math.max(0, maxDischargeW)
  };
}

export const EnergyEngine = {
  balance(system, series = [], opts = {}) {
    const primary = BatteryEngine.summary(system, opts.loadW);
    const battery = makeStore(
      primary.capacityWh, primary.soc, primary.dod,
      primary.chargeEff, primary.dischargeEff,
      primary.maxChargeW, primary.maxDischargeW
    );
    // A power station is included only when its current SoC is explicitly known.
    // Capacity alone is not enough to assume that the device is full.
    const psCapacity = Math.max(0, n(system.powerStationWh, 0));
    const psConfigured = Number.isFinite(Number(system.powerStationSoc)) &&
      system.powerStationSoc !== '' && system.powerStationSoc !== null;
    const powerStation = psCapacity > 0 && psConfigured
      ? makeStore(
          psCapacity,
          n(system.powerStationSoc, 0),
          n(system.powerStationDod, 90) / 100,
          n(system.powerStationChargeEff, 90) / 100,
          n(system.powerStationDischargeEff, 90) / 100,
          n(system.powerStationMaxChargeW, 0),
          n(system.powerStationMaxDischargeW, 0)
        )
      : null;

    const stores = powerStation ? [battery, powerStation] : [battery];
    const dailyLoadWh = Math.max(0, n(system.avgLoadW, 80) * n(system.loadHours, 24));
    const defaultLoadWh = Math.max(0, n(opts.loadWhPerHour, dailyLoadWh / 24));
    let totalProduction = 0, totalLoad = 0, totalDeficit = 0, totalSurplus = 0;
    let totalCharge = 0, totalDischarge = 0;

    const rows = series.map((h, index) => {
      const dt = Math.max(0, n(h.durationHours, 1));
      const productionW = Math.max(0, n(h.power, 0));
      const productionWh = productionW * dt;
      const loadWh = Math.max(0, n(h.loadWh, defaultLoadWh * dt));
      const directUseWh = Math.min(productionWh, loadWh);
      let surplusWh = Math.max(0, productionWh - directUseWh);
      let deficitWh = Math.max(0, loadWh - directUseWh);
      let chargeStoredWh = 0, dischargeDeliveredWh = 0;

      // Charge in order: primary battery, then power station.
      for (const store of stores) {
        if (surplusWh <= 0 || store.capacity <= 0) continue;
        const roomInputWh = Math.max(0, store.capacity - store.energy) / store.chargeEff;
        const powerLimitWh = store.maxChargeW > 0 ? store.maxChargeW * dt : Infinity;
        const inputWh = Math.min(surplusWh, roomInputWh, powerLimitWh);
        const stored = inputWh * store.chargeEff;
        store.energy = Math.min(store.capacity, store.energy + stored);
        surplusWh -= inputWh;
        chargeStoredWh += stored;
      }

      // Discharge in order: primary battery, then power station.
      for (const store of stores) {
        if (deficitWh <= 0 || store.capacity <= 0) continue;
        const availableInternalWh = Math.max(0, store.energy - store.minWh);
        const powerLimitWh = store.maxDischargeW > 0 ? store.maxDischargeW * dt : Infinity;
        const delivered = Math.min(deficitWh, availableInternalWh * store.dischargeEff, powerLimitWh);
        store.energy -= delivered / store.dischargeEff;
        deficitWh -= delivered;
        dischargeDeliveredWh += delivered;
      }

      const soc = battery.capacity > 0 ? battery.energy / battery.capacity * 100 : 0;
      const psSoc = powerStation?.capacity > 0
        ? powerStation.energy / powerStation.capacity * 100 : null;
      totalProduction += productionWh;
      totalLoad += loadWh;
      totalDeficit += deficitWh;
      totalSurplus += surplusWh;
      totalCharge += chargeStoredWh;
      totalDischarge += dischargeDeliveredWh;

      return {
        ...h, production: productionW, productionWh, load: dt > 0 ? loadWh / dt : 0,
        loadWh, directUseWh, charge: dt > 0 ? chargeStoredWh / dt : 0,
        chargeWh: chargeStoredWh, discharge: dt > 0 ? dischargeDeliveredWh / dt : 0,
        dischargeWh: dischargeDeliveredWh, deficit: dt > 0 ? deficitWh / dt : 0,
        deficitWh, surplus: dt > 0 ? surplusWh / dt : 0, surplusWh,
        soc: clamp(soc, 0, 100), powerStationSoc: psSoc, index
      };
    });

    return {
      rows, totalProduction, totalLoad, totalDeficit, totalSurplus,
      totalCharge, totalDischarge,
      finalSoc: battery.capacity > 0 ? clamp(battery.energy / battery.capacity * 100, 0, 100) : 0,
      finalPowerStationSoc: powerStation?.capacity > 0
        ? clamp(powerStation.energy / powerStation.capacity * 100, 0, 100) : null,
      powerStationIncluded: Boolean(powerStation), battery: primary
    };
  }
};

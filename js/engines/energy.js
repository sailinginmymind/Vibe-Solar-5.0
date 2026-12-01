import { BatteryEngine } from './battery.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const n = (v, d) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
};

export const EnergyEngine = {
  balance(system, series = [], opts = {}) {
    const battery = BatteryEngine.summary(system, opts.loadW);
    const capacity = battery.capacityWh;
    const minSoc = 100 - battery.dod * 100;

    let soc = clamp(n(system.soc, 0), 0, 100);
    let totalProduction = 0;
    let totalLoad = 0;
    let totalDeficit = 0;
    let totalSurplus = 0;

    const dailyLoadWh =
      n(system.avgLoadW, 80) * n(system.loadHours, 24);

    const loadWhPerHour = Math.max(
      0,
      n(opts.loadWhPerHour, dailyLoadWh / 24)
    );

    const rows = series.map(h => {
      const production = Math.max(0, n(h.power, 0));
      const load = loadWhPerHour;
      const net = production - load;

      let charge = 0;
      let discharge = 0;
      let deficit = 0;
      let surplus = 0;

      if (net >= 0) {
        const room = capacity * (1 - soc / 100);
        const chargeLimit =
          battery.maxChargeW > 0 ? battery.maxChargeW : Infinity;

        charge = Math.min(net * battery.chargeEff, room, chargeLimit);
        if (capacity > 0) soc += charge / capacity * 100;
        surplus = Math.max(0, net - charge / battery.chargeEff);
        totalSurplus += surplus;
      } else {
        const need = -net;
        const available = Math.max(
          0,
          capacity * (soc / 100 - minSoc / 100)
        );
        const dischargeLimit =
          battery.maxDischargeW > 0 ? battery.maxDischargeW : Infinity;

        discharge = Math.min(need, available, dischargeLimit);
        if (capacity > 0) soc -= discharge / capacity * 100;
        deficit = Math.max(0, need - discharge * battery.dischargeEff);
        totalDeficit += deficit;
      }

      totalProduction += production;
      totalLoad += load;

      return {
        ...h,
        production,
        load,
        charge,
        discharge,
        deficit,
        surplus,
        soc: clamp(soc, 0, 100)
      };
    });

    return {
      rows,
      totalProduction,
      totalLoad,
      totalDeficit,
      totalSurplus,
      finalSoc: clamp(soc, 0, 100),
      battery
    };
  }
};
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const n = (v, d) => Number.isFinite(Number(v)) ? Number(v) : d;

export const BatteryEngine = {
  capacityWh(system) {
    return Math.max(0, n(system.batteryAh, 0) * Math.max(0, n(system.voltage, 12)));
  },
  dod(system) { return clamp(n(system.dod, 80), 0, 100) / 100; },
  usableWh(system) { return this.capacityWh(system) * this.dod(system); },
  storedWh(system) {
    return this.capacityWh(system) * clamp(n(system.soc, 0), 0, 100) / 100;
  },
  summary(system, loadW = 0) {
    const capacityWh = this.capacityWh(system);
    const dod = this.dod(system);
    const soc = clamp(n(system.soc, 0), 0, 100);
    const storedWh = capacityWh * soc / 100;
    const minWh = capacityWh * (1 - dod);
    const remainingUsableWh = Math.max(0, storedWh - minWh);
    const chargeEff = clamp(n(system.chargeEff, 95) / 100, 0.1, 1);
    const dischargeEff = clamp(n(system.dischargeEff, 95) / 100, 0.1, 1);
    const maxChargeW = Math.max(0, n(system.maxChargeW, 0));
    const maxDischargeW = Math.max(0, n(system.maxDischargeW, 0));
    const averageLoadW = Math.max(0, n(loadW, 0));
    const deliverableWh = remainingUsableWh * dischargeEff;
    const autonomyH = averageLoadW > 0 ? deliverableWh / averageLoadW : 0;
    const timeToFullH = maxChargeW > 0
      ? Math.max(0, capacityWh - storedWh) / (maxChargeW * chargeEff) : 0;
    const timeToEmptyH = autonomyH;
    return {
      capacityWh, usableWh: capacityWh * dod, storedWh, remainingUsableWh,
      deliverableWh, soc, dod, chargeEff, dischargeEff, maxChargeW,
      maxDischargeW, averageLoadW, autonomyH, timeToFullH, timeToEmptyH, minWh
    };
  }
};

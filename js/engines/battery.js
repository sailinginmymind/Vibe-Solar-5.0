const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const n = (v, d) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
};

export const BatteryEngine = {
  capacityWh(system) {
    return Math.max(0, n(system.batteryAh, 0) * Math.max(1, n(system.voltage, 12)));
  },

  dod(system) {
    return clamp(n(system.dod, 80), 0, 100) / 100;
  },

  usableWh(system) {
    return this.capacityWh(system) * this.dod(system);
  },

  storedWh(system) {
    const capacity = this.capacityWh(system);
    const soc = clamp(n(system.soc, 0), 0, 100);
    return capacity * soc / 100;
  },

  summary(system, loadW = 0) {
    const capacityWh = this.capacityWh(system);
    const dod = this.dod(system);
    const usableWh = capacityWh * dod;
    const soc = clamp(n(system.soc, 0), 0, 100);
    const storedWh = capacityWh * soc / 100;
    const minWh = capacityWh * (1 - dod);
    const remainingUsableWh = Math.max(0, storedWh - minWh);

    const chargeEff = clamp(n(system.chargeEff, 95) / 100, 0.1, 1);
    const dischargeEff = clamp(n(system.dischargeEff, 95) / 100, 0.1, 1);
    const maxChargeW = Math.max(0, n(system.maxChargeW, 0));
    const maxDischargeW = Math.max(0, n(system.maxDischargeW, 0));
    const averageLoadW = Math.max(0, n(loadW, 0));

    const autonomyH = averageLoadW > 0 ? remainingUsableWh / averageLoadW : 0;
    const timeToFullH =
      maxChargeW > 0
        ? (capacityWh - storedWh) / (maxChargeW * chargeEff)
        : 0;
    const timeToEmptyH =
      averageLoadW > 0 ? remainingUsableWh / (averageLoadW / dischargeEff) : 0;

    return {
      capacityWh,
      usableWh,
      storedWh,
      remainingUsableWh,
      soc,
      dod,
      chargeEff,
      dischargeEff,
      maxChargeW,
      maxDischargeW,
      averageLoadW,
      autonomyH,
      timeToFullH,
      timeToEmptyH,
      minWh
    };
  }
};
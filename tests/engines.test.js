import test from 'node:test';
import assert from 'node:assert/strict';
import { SolarEngine } from '../js/engines/solar.js';
import { BatteryEngine } from '../js/engines/battery.js';
import { EnergyEngine } from '../js/engines/energy.js';

test('potenza installata = potenza modulo × numero moduli', () => {
  assert.equal(SolarEngine.installedWp({ panels: 200, panelCount: 2 }), 400);
});

test('posizione solare: elevazione positiva vicino al mezzogiorno solare a Pisa', () => {
  const sun = SolarEngine.solarPosition(43.7, 10.4, new Date('2026-03-20T11:20:00Z'));
  assert.ok(sun.elevation > 40 && sun.elevation < 60, `elevazione ${sun.elevation}`);
});

test('di notte la produzione FV è zero', () => {
  const result = SolarEngine.powerFromIrradiance(
    { panels: 200, panelCount: 2, tilt: 30, azimuth: 180 },
    { lat: 43.7, lon: 10.4, date: new Date('2026-03-20T02:00:00Z'), ghi: 0, dni: 0, dhi: 0 }
  );
  assert.equal(result.power, 0);
});

test('autonomia considera efficienza di scarica e DoD', () => {
  const b = BatteryEngine.summary({
    batteryAh: 100, voltage: 12, soc: 65, dod: 80, dischargeEff: 95
  }, 80);
  assert.ok(Math.abs(b.remainingUsableWh - 540) < 1e-8);
  assert.ok(Math.abs(b.autonomyH - 6.4125) < 1e-6);
});

test('bilancio carica correttamente la batteria applicando efficienza', () => {
  const result = EnergyEngine.balance({
    batteryAh: 100, voltage: 12, soc: 50, dod: 80,
    chargeEff: 90, dischargeEff: 90, avgLoadW: 0, loadHours: 0,
    maxChargeW: 0, maxDischargeW: 0
  }, [{ power: 100, durationHours: 1 }], { loadWhPerHour: 0 });
  assert.ok(Math.abs(result.rows[0].chargeWh - 90) < 1e-8);
  assert.ok(Math.abs(result.finalSoc - 57.5) < 1e-8);
});

test('bilancio scarica applicando l\'efficienza e limita il DoD', () => {
  const result = EnergyEngine.balance({
    batteryAh: 100, voltage: 12, soc: 50, dod: 80,
    chargeEff: 90, dischargeEff: 90, avgLoadW: 0, loadHours: 0,
    maxChargeW: 0, maxDischargeW: 0
  }, [{ power: 0, durationHours: 1 }], { loadWhPerHour: 100 });
  assert.ok(Math.abs(result.rows[0].dischargeWh - 100) < 1e-8);
  assert.ok(Math.abs(result.rows[0].deficitWh) < 1e-8);
  assert.ok(Math.abs(result.finalSoc - 40.7407407407) < 1e-6);
});

test('power station non è conteggiata se il SoC è sconosciuto', () => {
  const result = EnergyEngine.balance({
    batteryAh: 0, voltage: 12, soc: 0, dod: 80,
    powerStationWh: 1000, powerStationSoc: null,
    avgLoadW: 0, loadHours: 0
  }, [{ power: 0, durationHours: 1 }], { loadWhPerHour: 100 });
  assert.equal(result.powerStationIncluded, false);
  assert.equal(result.totalDeficit, 100);
});

test('power station è conteggiata se il SoC è esplicitato', () => {
  const result = EnergyEngine.balance({
    batteryAh: 0, voltage: 12, soc: 0, dod: 80,
    powerStationWh: 1000, powerStationSoc: 100,
    powerStationDod: 90, powerStationDischargeEff: 90,
    avgLoadW: 0, loadHours: 0
  }, [{ power: 0, durationHours: 1 }], { loadWhPerHour: 100 });
  assert.equal(result.powerStationIncluded, true);
  assert.equal(result.totalDeficit, 0);
  assert.ok(result.finalPowerStationSoc < 100);
});

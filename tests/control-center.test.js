import test from 'node:test';
import assert from 'node:assert/strict';
import { ControlCenter } from '../js/engines/control-center.js';

const base = { batteryAh:100, voltage:12, soc:50, dod:80, chargeEff:90, dischargeEff:90, maxChargeW:0, maxDischargeW:0, avgLoadW:100, loadHours:24, loadProfiles:[] };

test('dispatch gives priority to direct PV, then charges and discharges storage', () => {
  const r = ControlCenter.simulate(base, [
    { time:'2026-12-01T10:00:00Z', power:300, durationHours:1 },
    { time:'2026-12-01T20:00:00Z', power:0, durationHours:1 }
  ]);
  assert.equal(r.rows[0].directWh, 100);
  assert.equal(r.rows[0].chargeInputWh, 200);
  assert.ok(r.rows[1].batteryOutWh > 0);
  assert.equal(r.unservedWh, 0);
});

test('discharge respects DoD reserve and reports unserved energy', () => {
  const r = ControlCenter.simulate({ ...base, soc:20, dod:80 }, [{ time:'2026-12-01T01:00:00Z', power:0, durationHours:1, load:1000 }]);
  assert.ok(r.unservedWh > 0);
  assert.ok(r.finalSoc >= 19.99);
});

test('power station is included only when its SoC is known', () => {
  const unknown = ControlCenter.simulate({ ...base, batteryAh:0, powerStationWh:1000, powerStationSoc:null }, [{time:'2026-12-01T01:00:00Z',power:0,load:100,durationHours:1}]);
  const known = ControlCenter.simulate({ ...base, batteryAh:0, powerStationWh:1000, powerStationSoc:100 }, [{time:'2026-12-01T01:00:00Z',power:0,load:100,durationHours:1}]);
  assert.equal(unknown.capacityWh, 0);
  assert.equal(known.capacityWh, 1000);
  assert.ok(known.unservedWh < unknown.unservedWh);
});

test('economics and alerts are finite and bounded', () => {
  const r = ControlCenter.simulate(base, [{time:'2026-12-01T12:00:00Z',power:250,load:100,durationHours:1}]);
  const e = ControlCenter.economics(r, {tariff:0.3,exportTariff:0.08,co2:0.23});
  assert.ok(Number.isFinite(e.totalEuro));
  assert.ok(e.avoidedCo2Kg >= 0);
  assert.ok(ControlCenter.alerts(r, base).length > 0);
});

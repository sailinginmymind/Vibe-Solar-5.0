import test from 'node:test';
import assert from 'node:assert/strict';
import { LoadEngine } from '../js/engines/loads.js';

test('profilo attivo nella fascia oraria e nel giorno selezionato', () => {
  const p = { name:'Boiler', powerW:1200, startHour:7, endHour:8, days:[1] };
  assert.equal(LoadEngine.wattsAt([p], new Date('2026-11-30T07:30:00Z')), 1200); // Monday
  assert.equal(LoadEngine.wattsAt([p], new Date('2026-11-30T08:00:00Z')), 0);
  assert.equal(LoadEngine.wattsAt([p], new Date('2026-12-01T07:30:00Z')), 0);
});

test('profilo notturno attraversa correttamente la mezzanotte', () => {
  const p = { name:'Frigo', powerW:80, startHour:22, endHour:6, days:[1] };
  assert.equal(LoadEngine.wattsAt([p], new Date('2026-11-30T23:00:00Z')), 80);
  assert.equal(LoadEngine.wattsAt([p], new Date('2026-12-01T02:00:00Z')), 80);
  assert.equal(LoadEngine.wattsAt([p], new Date('2026-12-01T07:00:00Z')), 0);
});

test('profili disabilitati non contribuiscono al carico', () => {
  assert.equal(LoadEngine.wattsAt([{ powerW:500, startHour:0, endHour:24, enabled:false }], new Date('2026-12-01T12:00:00Z')), 0);
});

test('riepilogo settimanale integra i consumi', () => {
  const summary = LoadEngine.summary([{ powerW:100, startHour:0, endHour:24, days:[1,2,3,4,5,6,0] }]);
  assert.equal(summary.averageDailyWh, 2400);
  assert.equal(summary.peakW, 100);
});

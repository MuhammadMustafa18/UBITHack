import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandDashboard } from './commandDashboard.js';

test('dashboard uses reviewed practice priority without modifying reports', () => {
  const report = { id: 'demo', score: 90, rank: 'P1', danger: 'life' };
  const signals = CommandDashboard.prototype.signals.call({ ui: { rescueDashboard: { _ranked: () => [report] } } });
  assert.equal(signals[0].llmScore, 90);
  assert.equal(signals[0].timestamp, 'Practice record');
  assert.equal(report.llmScore, undefined);
});

test('hydrograph moves its cursor without regenerating unchanged SVG', () => {
  let writes = 0;
  const cursor = { setAttribute() {} };
  const chart = { set innerHTML(value) { writes++; }, querySelector() { return cursor; } };
  const scenario = { waypoints: [{ name:'Start', timeHours:0, dischargeCusecs:100 }, { name:'Crest', timeHours:10, dischargeCusecs:200 }] };
  let magnitude = 1;
  const subject = { r: { chart }, scenario: () => scenario, multiplier: () => magnitude, telemetry: () => ({simHours:2}) };
  for (let frame=0; frame<20; frame++) CommandDashboard.prototype.renderChart.call(subject);
  assert.equal(writes, 1);
  magnitude=2;
  CommandDashboard.prototype.renderChart.call(subject);
  assert.equal(writes, 2);
});

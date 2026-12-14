import test from 'node:test';
import assert from 'node:assert/strict';
import { RescueDashboardUI } from './rescueDashboard.js';

test('accelerated scenario time does not replace rescue controls when priority is unchanged', () => {
  let listener;
  let renders = 0;
  let telemetry = {
    active: true,
    scenarioKey: 'glacier',
    simHours: 0,
    crestLon: 0,
    crestLat: 0,
  };
  const dashboard = new RescueDashboardUI({
    floodEngine: {
      subscribe(callback) {
        listener = callback;
        return () => {
          listener = null;
        };
      },
      getCurrentTelemetry() {
        return telemetry;
      },
    },
  });
  dashboard.visible = true;
  dashboard._render = () => renders++;
  listener(telemetry);
  for (let hour = 1; hour < 100; hour++)
    listener({ ...telemetry, simHours: hour });
  assert.equal(renders, 1);
  telemetry = { ...telemetry, active: false };
  listener(telemetry);
  assert.equal(renders, 2);
  dashboard.destroy();
  assert.equal(listener, null);
});

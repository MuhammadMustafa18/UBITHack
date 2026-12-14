import { ResourceDefenseGame } from './resourceDefenseGame.js';
let game;
export let rescueDashboard;
export function setRescueDashboard(dashboard) {
  rescueDashboard = dashboard;
}
export function getExerciseGame(viewer = null, engine = null) {
  game ||= new ResourceDefenseGame(viewer, engine);
  if (viewer && game.viewer !== viewer) {
    game.viewer = viewer;
    game.floodEngine = engine;
    game._unsubscribe?.();
    game._unsubscribe = engine?.subscribe((telemetry) =>
      game._onTelemetry(telemetry),
    );
  }
  return game;
}

export function clearExerciseSession() {
  game = undefined;
  rescueDashboard = undefined;
}

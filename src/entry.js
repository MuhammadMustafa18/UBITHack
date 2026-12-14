import './ui/styles/floodtrace-entry.css';
const root = document.createElement('main');
root.id = 'floodtrace-entry';
// i18n-ignore: English-only demo controls; the advisory language is selected separately.
root.innerHTML = `<header class="ft-header"><a href="/" class="ft-brand"><img src="/logo.svg" alt="" width="38" height="38">Agaahi <span>FloodTrace Pakistan</span></a><span>Hackathon proof of concept</span></header>
<section class="ft-welcome"><h1>Explore a flood scenario.<br>Plan a practice response.</h1><p>Follow a modeled hazard through Pakistan’s river basin, inspect an affected location, review an incident and decide how to allocate a simulated response.</p><nav aria-label="Start the demonstration"><a class="ft-button ft-primary" href="/map">Open 3D map</a><a class="ft-button" href="/rescue">Start rescue exercise</a></nav>
<div class="ft-journey"><h2>From hazard to response</h2><ol><li><strong>Model a hazard</strong><span>Choose a scenario, severity and timeline.</span></li><li><strong>Inspect a location</strong><span>Explore exposure and illustrative risk overlays.</span></li><li><strong>Review an incident</strong><span>Add fictional details and check rule-based priority.</span></li><li><strong>Decide a response</strong><span>Reserve a demo unit and follow its simulated dispatch.</span></li></ol></div><p class="ft-limit">Open access · No sign-in required. Modeled scenarios are demonstrations, not validated forecasts. Practice actions do not contact emergency services.</p><p id="ft-start-status" role="status"></p></section>`;
document.body.append(root);
let mapModule;
let routeGeneration = 0;
let standalone;
export function isMapRoute(location = window.location) {
  return (
    location.pathname !== '/rescue' &&
    (location.pathname !== '/' || !!location.search || !!location.hash)
  );
}
export async function renderRoute() {
  const generation = ++routeGeneration;
  const welcome = !isMapRoute() && location.pathname !== '/rescue';
  document.body.classList.toggle('ft-entry-visible', welcome);
  root.hidden = !welcome;
  if (welcome) {
    standalone?.unmount();
    return;
  }
  if (location.pathname === '/rescue' && !mapModule) {
    const { RescueDashboardUI } = await import('./ui/rescueDashboard.js');
    const session = await import('./simulation/exerciseSession.js');
    if (!standalone) {
      standalone = new RescueDashboardUI({
        resourceDefenseGame: session.getExerciseGame(),
        onReturnToMap: () => navigate('/map'),
        onLocateOnGlobe: (incident) => {
          const params = incident.coords
            ? `#lat=${incident.coords[1]}&lon=${incident.coords[0]}&alt=5000`
            : '';
          navigate('/map' + params);
        },
      });
      session.setRescueDashboard(standalone);
    }
    if (generation === routeGeneration) standalone.mount();
    return;
  }
  if (!mapModule) {
    standalone?.unmount();
    sessionStorage.setItem('gev:first-run-mission-session:v1', 'dismissed');
    mapModule = import('./main.js').catch((error) => {
      mapModule = null;
      root.hidden = false;
      document.body.classList.add('ft-entry-visible');
      document.querySelector('#ft-start-status').textContent =
        // i18n-ignore: English-only demo controls; the advisory language is selected separately.
        `Map could not start: ${error.message}. Try again.`;
    });
    await mapModule;
  }
}
export async function getMapApplication() {
  return (await mapModule)?.application;
}
export function navigate(url) {
  history.pushState(null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
root.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (
    !link ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey ||
    event.button
  )
    return;
  event.preventDefault();
  navigate(link.getAttribute('href'));
});
window.addEventListener('popstate', renderRoute);
renderRoute();

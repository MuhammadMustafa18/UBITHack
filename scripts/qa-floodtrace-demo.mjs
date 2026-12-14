/** End-to-end demo gate. External map services are isolated with deterministic responses;
 * real Cesium providers, camera, UI, engines and router run normally. No emergency API calls. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer';
const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = process.env.QA_OUTPUT_DIR || 'work/demo-shots';
mkdirSync(output, { recursive: true });
const executablePath =
  process.env.CHROME_PATH ||
  [
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find(existsSync);
const browser = await puppeteer.launch({
  headless: true,
  executablePath,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const TILE_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWMIyikHAAJJATbAR49fAAAAAElFTkSuQmCC';
const checks = [];
const check = (name, value) => {
  assert.ok(value, name);
  checks.push(name);
  console.log('PASS:', name);
};
try {
  const page = await browser.newPage();
  const headerBrandClearOfSearch = () =>
    page.evaluate(() => {
      const brand = document.querySelector('.cd-brand').getBoundingClientRect();
      const logo = document.querySelector('.cd-logo').getBoundingClientRect();
      const search = document.querySelector('.cd-search-slot').getBoundingClientRect();
      return brand.right <= search.left && logo.right <= brand.right;
    });
  page.setDefaultTimeout(60000);
  check(
    'fixture map tiles decode in the browser',
    await page.evaluate((png) => new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image.naturalWidth === 1 && image.naturalHeight === 1);
      image.onerror = () => resolve(false);
      image.src = 'data:image/png;base64,' + png;
    }), TILE_PNG),
  );
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  const submissions = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('PAGEERROR', e.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error')
      console.log('BROWSER', msg.text().slice(0, 180));
  });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('/api/'))
      return request.respond({
        status: 404,
        contentType: 'application/json',
        body: '{}',
      });
    if (request.method() !== 'GET' && /rescue|supabase|triage/.test(url)) {
      submissions.push(url);
      return request.abort();
    }
    if (url.includes('World_Imagery/MapServer') && !url.includes('/tile/')) {
      return request.respond({
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          currentVersion: 10.3,
          fullExtent: {
            xmin: -20037508,
            ymin: -20037508,
            xmax: 20037508,
            ymax: 20037508,
            spatialReference: { wkid: 102100 },
          },
          tileInfo: {
            rows: 256,
            cols: 256,
            format: 'JPEG',
            origin: { x: -20037508.342787, y: 20037508.342787 },
            spatialReference: { wkid: 102100 },
            lods: Array.from({ length: 20 }, (_, level) => ({
              level,
              resolution: 156543.033928 / 2 ** level,
              scale: 591657527.591555 / 2 ** level,
            })),
          },
        }),
      });
    }
    // Fixture tiles avoid measuring service latency or submitting anything remotely.
    if (url.includes('/tile/') || url.includes('tile.openstreetmap.org'))
      return request.respond({
        contentType: 'image/png',
        headers: { 'access-control-allow-origin': '*' },
        body: Buffer.from(
          TILE_PNG,
          'base64',
        ),
      });
    if (
      !url.startsWith(base) &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    )
      return request.abort();
    request.continue();
  });
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  check(
    'welcome renders',
    await page.$eval('#floodtrace-entry', (el) => !el.hidden),
  );
  check(
    'welcome defers globe and Cesium application modules',
    await page.evaluate(
      () =>
        !document.querySelector('.cesium-widget') &&
        !performance
          .getEntriesByType('resource')
          .some((r) => /\/src\/main.js/.test(r.name)),
    ),
  );
  await page.screenshot({ path: output + '/welcome.png' });
  await page.click('a[href="/map"]');
  const progress = setInterval(
    () =>
      page
        .evaluate(() => document.querySelector('.loader-status')?.textContent)
        .then((s) => console.log('Loading:', s))
        .catch(() => {}),
    15000,
  );
  try {
    await page.waitForSelector('#gmaps-nav-capsule', { timeout: 180000 });
  } finally {
    clearInterval(progress);
  }
  await page.waitForFunction(() => window.__godsEyeView, { timeout: 180000 });
  check('dark dashboard theme is active', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sc-background').trim() === '#09090b'));
  check('desktop branding stays clear of search', await headerBrandClearOfSearch());
  await new Promise((resolve) => setTimeout(resolve, 4500));
  check(
    'new entry suppresses the legacy mission overlay',
    await page.evaluate(() => {
      const el = document.querySelector('#first-run-launcher');
      return !el || el.hidden;
    }),
  );

  await page.evaluate(async () => {
    const { getMapApplication } = await import(
      document.querySelector('script[src*="/src/entry.js"]').src
    );
    const application = await getMapApplication();
    window.demoComponents = application.getComponents();
    window.demoUI = window.demoComponents.controls.googleMapsUI;
    const v = window.demoComponents.scene.viewer;
    v.camera.cancelFlight();
    v.camera.setView({
      destination: (
        await import('/node_modules/.vite/deps/cesium.js')
      ).Cartesian3.fromDegrees(69.3451, 30.3753, 1450000),
      orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 },
    });
  });
  check(
    'normal entry starts actual map',
    await page.evaluate(() => !!window.demoComponents.scene.viewer),
  );
  check('shared map label canvas is visible', await page.$eval(
    '#world-overlay-root', (el) => getComputedStyle(el).display !== 'none',
  ));
  const toolsVisible = () => page.$eval('#right-context-rail',
    (el) => getComputedStyle(el).display !== 'none');
  check('secondary map tools start hidden', !(await toolsVisible()));
  await page.click('#cd-tab-more');
  await page.click('.cd-more-menu [data-act="tools"]');
  check('More reveals working map tools', await toolsVisible());
  await page.click('#cd-tab-more');
  await page.click('.cd-more-menu [data-act="tools"]');
  check('secondary map tools can be hidden again', !(await toolsVisible()));
  const camera = () =>
    page.evaluate(async () => {
      const { readCameraTargetFrame } =
        await import('/src/ui/cameraOrientationControls.js');
      const f = readCameraTargetFrame(window.demoComponents.scene.viewer);
      return (
        f && {
          range: f.range,
          heading: f.heading,
          pitch: f.pitch,
          target: [f.target.x, f.target.y, f.target.z],
        }
      );
    });
  let before = await camera();
  assert.ok(before, 'camera target available');
  await page.click('#gmaps-btn-zoom-in');
  let after = await camera();
  check('zoom in decreases target range', after.range < before.range * 0.8);
  await page.click('#gmaps-btn-zoom-out');
  after = await camera();
  check(
    'zoom out restores range',
    Math.abs(after.range / before.range - 1) < 0.02,
  );
  await page.click('#gmaps-btn-rotate-right');
  after = await camera();
  check(
    'rotate right changes bearing',
    Math.abs(after.heading - before.heading) > 0.1,
  );
  await page.click('#gmaps-btn-rotate-left');
  after = await camera();
  check(
    'rotate left restores bearing',
    Math.abs(
      Math.atan2(
        Math.sin(after.heading - before.heading),
        Math.cos(after.heading - before.heading),
      ),
    ) < 0.02,
  );
  console.log(
    'Camera target displacement m:',
    Math.hypot(...after.target.map((v, i) => v - before.target[i])),
    { before, after },
  );
  check(
    'rotation keeps inspected location stable',
    Math.hypot(...after.target.map((v, i) => v - before.target[i])) <
      before.range * 0.001,
  );
  await page.click('#gmaps-btn-tilt');
  check('tilt changes orbit pitch', (await camera()).pitch > -0.8);
  await page.click('#gmaps-btn-compass');
  check(
    'north reset',
    Math.abs(
      Math.atan2(
        Math.sin((await camera()).heading),
        Math.cos((await camera()).heading),
      ),
    ) < 0.02,
  );
  await page.evaluate(
    () =>
      (window.demoComponents.scene.viewer.scene.screenSpaceCameraController.enableInputs = false),
  );
  before = await camera();
  await page.click('#gmaps-btn-zoom-in');
  check(
    'disabled camera inputs respected',
    Math.abs((await camera()).range - before.range) < 1,
  );
  await page.evaluate(
    () =>
      (window.demoComponents.scene.viewer.scene.screenSpaceCameraController.enableInputs = true),
  );
  check(
    'optional overlays initially have no entities',
    await page.evaluate(
      () =>
        !window.demoUI.pakistanLayers._populationEntities.length &&
        !window.demoUI.pakistanLayers._resourceEntities.length,
    ),
  );
  const commandDashboard = await page.evaluate(() => Boolean(window.demoUI.commandDashboard));
  check('current command dashboard is retained', commandDashboard);
  check('optional Agaahi globe grid is deferred', await page.evaluate(() => !window.demoUI.riskLayer.grid));
  await page.click('.cd-header [data-act="hamburger"]');
  await page.click('label:has(#gmaps-check-pop)');
  await page.click('label:has(#gmaps-check-resources)');
  check(
    'optional overlays activate on demand',
    await page.evaluate(
      () =>
        window.demoUI.pakistanLayers._populationEntities.length > 0 &&
        window.demoUI.pakistanLayers._resourceEntities.length > 0,
    ),
  );
  await page.click('[data-map-type="osm"]');
  await page.waitForFunction(
    () =>
      window.demoComponents.scene.mapStackController.getActiveId() === 'osm',
  );
  check(
    'basemap actually switches to OSM provider',
    await page.evaluate(
      () =>
        window.demoComponents.scene.viewer.imageryLayers.get(0).imageryProvider
          .constructor.name === 'OpenStreetMapImageryProvider',
    ),
  );
  await page.click('[data-map-type="esri-imagery"]');
  await page.waitForFunction(
    () =>
      window.demoComponents.scene.mapStackController.getActiveId() ===
      'esri-imagery',
  );
  check(
    'basemap actually switches to ArcGIS provider',
    await page.evaluate(
      () =>
        window.demoComponents.scene.viewer.imageryLayers.get(0).imageryProvider
          .constructor.name === 'ArcGisMapServerImageryProvider',
    ),
  );
  await page.click('#gmaps-layers-close');
  await page.click('.cd-col-left [data-act="launch"]');
  await page.waitForFunction(() => window.demoComponents.controls.floodSimulationEngine.active);
  check('scenario launch succeeds', true);
  check('operations collapsed by default', await page.$eval('#cd-operations', el => el.hidden));
  await page.click('.cd-header [data-act="operations"]');
  await page.waitForSelector('#cd-operations:not([hidden]) .cd-fleet-row');
  check('operations disclosure renders resource controls', true);
  await page.click('.cd-header [data-act="operations"]');
  await page.click('.cd-timeline [data-act="tl-play"]');
  check(
    'playback pauses',
    await page.evaluate(
      () => !window.demoComponents.controls.floodSimulationEngine.playing,
    ),
  );
  await page.$eval('.cd-timeline [data-input="seek"]', (el) => {
    el.value = '5';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  check(
    'timeline seeks',
    await page.evaluate(
      () => window.demoComponents.controls.floodSimulationEngine.simHours >= 5,
    ),
  );
  await page.click('.cd-timeline [data-act="tl-play"]');
  const mapUrl = page.url();
  await page.click('#gmaps-pill-rescue');
  await page.waitForSelector('#rescue-dispatch');
  check(
    'rescue receives active scenario',
    await page.$eval('.rescue-exercise-note', (el) =>
      el.textContent.includes('Active scenario'),
    ),
  );
  await page.click('#rescue-dispatch');
  check(
    'simulated dispatch reserves shared pool',
    await page.evaluate(
      () => window.demoUI.resourceDefenseGame.incidentAssignments.size === 1,
    ),
  );
  await page.click('#btn-return-globe');
  check('map URL preserved on return', page.url() === mapUrl);
  check(
    'same simulation stays active',
    await page.evaluate(
      () => window.demoComponents.controls.floodSimulationEngine.active,
    ),
  );
  await page.goBack();
  await page.waitForFunction(
    () =>
      document
        .querySelector('#rescue-dashboard-container')
        ?.classList.contains('hidden') === false,
  );
  check('browser back restores rescue', true);
  await page.goForward();
  check(
    'browser forward restores map',
    await page.$eval('#rescue-dashboard-container', (el) =>
      el.classList.contains('hidden'),
    ),
  );
  await page.setViewport({ width: 390, height: 844 });
  await new Promise((resolve) => setTimeout(resolve, 300));
  check('mobile branding stays clear of search', await headerBrandClearOfSearch());
  check(
    'narrow-screen navigation fits viewport',
    await page.$eval('#gmaps-nav-capsule', (el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
    }),
  );
  check(
    'narrow-screen navigation is not covered by other controls',
    await page.$$eval('.gmaps-nav-btn', (buttons) =>
      buttons.every((button) => {
        const r = button.getBoundingClientRect();
        return (
          document
            .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            ?.closest('button') === button
        );
      }),
    ),
  );
  check(
    'mobile scenario dock fits above navigation',
    await page.$eval('#flood-sim-dock', (el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 100 && r.bottom <= innerHeight - 140;
    }),
  );
  check(
    'mobile scenario telemetry uses the dark theme foreground',
    await page.$eval('#flood-sim-dock .sim-tel-val', (el) =>
      getComputedStyle(el).color === 'rgb(250, 250, 250)',
    ),
  );
  await page.screenshot({ path: output + '/map-mobile.png' });
  await page.setViewport({ width: 1280, height: 900 });
  await page.click('.cd-col-left [data-act="stop"]');
  check(
    'scenario stops',
    await page.evaluate(
      () => !window.demoComponents.controls.floodSimulationEngine.active,
    ),
  );
  await page.screenshot({ path: output + '/map.png' });
  check(
    'root shared and embedded URLs remain map entries',
    await page.evaluate(async () => {
      const { isMapRoute } = await import(
        document.querySelector('script[src*="/src/entry.js"]').src
      );
      return (
        isMapRoute({
          pathname: '/',
          search: '',
          hash: '#lat=34&lon=72&alt=5000',
        }) && isMapRoute({ pathname: '/', search: '?embed=1', hash: '' })
      );
    }),
  );

  check('no emergency or registry submissions', submissions.length === 0);
  check('no uncaught browser errors', errors.length === 0);
  await page.evaluate(async () => {
    const { getMapApplication } = await import(
      document.querySelector('script[src*="/src/entry.js"]').src
    );
    const application = await getMapApplication();
    await application.destroy();
  });
  check(
    'destroy removes controls and rescue view',
    (await page.$('#gmaps-nav-capsule')) === null &&
      (await page.$('#rescue-dashboard-container')) === null,
  );
  writeFileSync(
    output + '/report.json',
    JSON.stringify(
      {
        checks,
        errors,
        submissions,
        tiles:
          'deterministic fixture tiles; not live-provider or GPU performance evidence',
      },
      null,
      2,
    ),
  );
} finally {
  await Promise.race([
    browser.close(),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
  browser.process()?.kill();
}

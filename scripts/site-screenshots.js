// Takes the website screenshots from the real app in a headless browser, with the bundled
// public-domain sample hymns and a mock OBS for the phone remote and stage view.
// Run: node scripts/site-screenshots.js   (needs Chrome or Edge)
const fs = require('node:fs');
const path = require('node:path');
const H = require('../tests/e2e/harness');
const { startMockObs } = require('../tests/e2e/mock-obs');

const OUT = path.join(__dirname, '..', 'website', 'img');
H.requireBrowserOrSkip();

async function size(page, width, height, scale = 1.5) {
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
}
async function shot(page, name) {
  await page.send('Emulation.setScrollbarsHidden', { hidden: true });
  await page.send('Page.bringToFront');   // background tabs do not repaint
  await H.sleep(900);   // let fades finish
  const r = await page.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.result.data, 'base64'));
  console.log('  ' + name);
}
// The overlays are transparent; keep them so, and let the website put a picture behind them.
const transparent = (page) => page.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await H.startServer();
  const obs = await startMockObs({ password: 'demo' });
  const dockBrowser = await H.launchBrowser();
  const phoneBrowser = await H.launchBrowser();
  const stageBrowser = await H.launchBrowser();
  let failed = false;
  try {
    const dock = await dockBrowser.newPage();
    await dock.goto(server.url + '/obs-setup.html');
    await dock.eval(`localStorage.clear(); localStorage.setItem('hymnflow-dock-settings', JSON.stringify({ animation: 'none', scriptureTarget: 'separate', obsWsEnabled: true, obsWsHost: '127.0.0.1', obsWsPort: ${obs.port}, obsWsPassword: 'demo' }))`);
    const overlay = await dockBrowser.newPage();
    await size(overlay, 1280, 720, 1);
    await overlay.goto(server.url + '/obs-overlay/index.html');
    await transparent(overlay);
    const layer = await dockBrowser.newPage();
    await size(layer, 1280, 720, 1);
    await layer.goto(server.url + '/obs-overlay/scripture.html');
    await transparent(layer);

    await size(dock, 420, 860);
    await dock.goto(server.url + '/obs-dock/index.html');
    await dock.waitFor("document.querySelectorAll('#hymnList .list-item').length >= 3 && window.HymnFlowBibleLookup");
    await dock.waitFor("document.getElementById('hotkeyChip').classList.contains('on')");
    await dock.eval("document.querySelector('#hymnList .list-item').click()");
    await shot(dock, 'dock-library.png');
    await dock.eval("document.querySelector('[data-tab=\"live\"]').click(); document.getElementById('displayToggle').click()");
    await shot(dock, 'dock-live.png');
    await overlay.waitFor("document.getElementById('overlay').classList.contains('visible')");
    await shot(overlay, 'overlay-hymn.png');

    const stage = await stageBrowser.newPage();
    await size(stage, 1280, 720, 1);
    await stage.goto(server.url + '/stage/index.html');
    await stage.eval(`localStorage.setItem('hymnflow-stage', JSON.stringify({ host: '127.0.0.1', port: ${obs.port}, password: 'demo' }))`);
    await stage.goto(server.url + '/stage/index.html');
    await stage.waitFor("!!document.querySelector('#current .ln')");
    await shot(stage, 'stage.png');

    const phone = await phoneBrowser.newPage();
    await size(phone, 390, 760, 2);
    await phone.goto(server.url + '/remote/index.html');
    await phone.eval(`localStorage.setItem('hymnflow-remote', JSON.stringify({ host: '127.0.0.1', port: ${obs.port}, password: 'demo', remember: true }))`);
    await phone.goto(server.url + '/remote/index.html');
    await phone.waitFor("document.getElementById('statusChip').classList.contains('chip-on') && document.getElementById('nowTitle').textContent === 'Amazing Grace'");
    await shot(phone, 'remote.png');

    await dock.eval(`(() => { document.getElementById('qsRef').value = 'John 3:16 (KJV)';
      document.getElementById('qsText').value = 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.';
      document.getElementById('btnQsDisplay').click(); })()`);
    await layer.waitFor("!document.getElementById('scripture').classList.contains('hidden')");
    await shot(layer, 'overlay-scripture.png');
  } catch (e) {
    failed = true;
    console.error(e.message);
  } finally {
    await dockBrowser.close(); await phoneBrowser.close(); await stageBrowser.close();
    await server.close();
    process.exit(failed ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });

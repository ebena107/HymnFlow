// Dock <-> (mock) OBS <-> phone remote / stage view, in three separate real browsers.
const assert = require('node:assert');
const H = require('./harness');
const { startMockObs } = require('./mock-obs');

H.requireBrowserOrSkip();

(async () => {
  const server = await H.startServer();
  const obs = await startMockObs({ password: 'secret' });
  const dockBrowser = await H.launchBrowser();
  const phoneBrowser = await H.launchBrowser({ lang: 'es-ES' });   // a Spanish phone
  const stageBrowser = await H.launchBrowser();
  const suite = H.createSuite('remote e2e');
  const dockUrl = server.url + '/obs-dock/index.html';

  const dock = await dockBrowser.newPage();
  const phone = await phoneBrowser.newPage();
  const stage = await stageBrowser.newPage();

  // The dock, connected to the mock OBS with the right password.
  await dock.goto(server.url + '/obs-setup.html');
  await dock.eval(`localStorage.clear(); localStorage.setItem('hymnflow-dock-settings', JSON.stringify({ obsWsEnabled: true, obsWsHost: '127.0.0.1', obsWsPort: ${obs.port}, obsWsPassword: 'secret' }))`);
  await dock.goto(dockUrl);
  await dock.waitFor("document.querySelectorAll('#hymnList .list-item').length >= 3");

  const connectRemote = (page, password = 'secret') => page.eval(`(async () => {
    localStorage.setItem('hymnflow-remote', JSON.stringify({ host: '127.0.0.1', port: ${obs.port}, password: ${JSON.stringify(password)}, remember: true }));
  })()`);

  suite.test('the dock connects to OBS with the password (handshake with SHA-256 auth)', async () => {
    await dock.waitFor("document.getElementById('hotkeyChip').classList.contains('on')");
    assert.equal(obs.clients.size >= 1, true);
  });

  suite.test('phone remote (Spanish) connects over plain http using the pure-JS SHA-256 and shows the state', async () => {
    await phone.goto(server.url + '/remote/index.html');
    await connectRemote(phone);
    await phone.goto(server.url + '/remote/index.html');
    await phone.waitFor("document.getElementById('statusChip').classList.contains('chip-on')");
    assert.equal(await phone.eval("document.documentElement.lang"), 'es', 'phone UI follows the phone language');
    assert.equal(await phone.eval("document.getElementById('statusChip').textContent"), 'Conectado');
    assert.equal(await phone.eval("document.getElementById('controlPanel').hidden"), false);
    // pick a hymn on the dock; the phone sees it
    await dock.eval("document.querySelector('#hymnList .list-item').click()");
    await phone.waitFor("document.getElementById('nowTitle').textContent === 'Amazing Grace'");
    assert.match(await phone.eval("document.getElementById('nowMeta').textContent"), /Versículo 1 de 4/);
    assert.deepEqual(phone.errors, [], phone.errors.join(' | '));
    assert.deepEqual(phone.violations, [], phone.violations.join(' | '));
  });

  suite.test('remote buttons drive the dock: next verse, display on/off, blank, restore', async () => {
    await phone.eval("document.querySelector('[data-action=\"next_verse\"]').click()");
    await phone.waitFor("/Versículo 2 de 4/.test(document.getElementById('nowMeta').textContent)");
    assert.equal(await dock.eval("document.getElementById('verseInfo').textContent.startsWith('Verse 2/4')"), true);

    // make sure the display is OFF, then one tap must turn it ON
    if (await phone.eval("document.getElementById('btnDisplay').classList.contains('on')")) {
      await phone.eval("document.querySelector('[data-action=\"blank\"]').click()");
      await phone.waitFor("!document.getElementById('btnDisplay').classList.contains('on')");
    }
    await phone.eval("document.querySelector('[data-action=\"toggle_display\"]').click()");
    await phone.waitFor("document.getElementById('btnDisplay').classList.contains('on')");
    assert.equal(JSON.parse(await dock.eval("localStorage.getItem('hymnflow-lowerthird-command')")).type, 'show');
    assert.match(await phone.eval("document.getElementById('nowLines').textContent"), /grace|Grace/);

    await phone.eval("document.querySelector('[data-action=\"blank\"]').click()");
    await phone.waitFor("!document.getElementById('btnDisplay').classList.contains('on')");
    assert.equal(JSON.parse(await dock.eval("localStorage.getItem('hymnflow-lowerthird-command')")).type, 'hide');

    await phone.eval("document.querySelector('[data-action=\"restore\"]').click()");
    await phone.waitFor("document.getElementById('btnDisplay').classList.contains('on')");
  });

  suite.test('stage view shows the verse with the on-screen lines, the next verse and the clock', async () => {
    await stage.goto(server.url + '/stage/index.html');
    await stage.eval(`localStorage.setItem('hymnflow-stage', JSON.stringify({ host: '127.0.0.1', port: ${obs.port}, password: 'secret' }))`);
    await stage.goto(server.url + '/stage/index.html');
    await stage.waitFor("document.getElementById('title').textContent === 'Amazing Grace'");
    assert.match(await stage.eval("document.getElementById('meta').textContent"), /Verse 2 of 4/);
    assert.ok(await stage.eval("document.querySelectorAll('#current .ln').length >= 2"));
    assert.ok(await stage.eval("document.querySelectorAll('#current .ln.on').length >= 1"), 'lines on screen are highlighted');
    assert.match(await stage.eval("document.getElementById('next').textContent"), /Next verse/);
    assert.match(await stage.eval("document.getElementById('clock').textContent"), /^\d\d:\d\d$/);
    assert.deepEqual(stage.errors, [], stage.errors.join(' | '));
    assert.deepEqual(stage.violations, [], stage.violations.join(' | '));
  });

  suite.test('a wrong password is reported clearly and nothing connects', async () => {
    const bad = await phoneBrowser.newPage();
    await bad.goto(server.url + '/remote/index.html');
    await bad.eval(`localStorage.setItem('hymnflow-remote', JSON.stringify({ host: '127.0.0.1', port: ${obs.port}, password: 'nope', remember: true }))`);
    await bad.goto(server.url + '/remote/index.html');
    await bad.waitFor("document.getElementById('statusChip').classList.contains('chip-bad')");
    assert.equal(await bad.eval("document.getElementById('controlPanel').hidden"), true);
    assert.equal(await bad.eval("document.getElementById('connectError').hidden"), false);
  });

  suite.test('an action broadcast like the Python script sends still works (backward compatible)', async () => {
    const before = await dock.eval("document.getElementById('verseInfo').textContent");
    obs.broadcast({ source: 'hymnflow', action: 'next_verse' });
    await dock.waitFor(`document.getElementById('verseInfo').textContent !== ${JSON.stringify(before)}`);
  });

  suite.test('hotkeys without Python: set up the scene, press an OBS hotkey, remove it again', async () => {
    await dock.eval("document.getElementById('obsConnPanel').open = true; document.getElementById('btnHotkeySetup').click()");
    await dock.waitFor("/Ready/.test(document.getElementById('hotkeySceneStatus').textContent)");
    const items = obs.scenes.get('HymnFlow Hotkeys');
    assert.equal(items.length, 11, 'one hidden source per action');
    assert.ok(items.every(i => i.sceneItemEnabled === false));
    // running set-up twice is harmless
    await dock.eval("document.getElementById('btnHotkeySetup').click()");
    await dock.sleep(600);
    assert.equal(obs.scenes.get('HymnFlow Hotkeys').length, 11);

    const before = await dock.eval("document.getElementById('verseInfo').textContent");
    assert.equal(obs.pressHotkey('HymnFlow: Next Verse'), true);
    await dock.waitFor(`document.getElementById('verseInfo').textContent !== ${JSON.stringify(before)}`);
    await dock.waitFor("true");
    const next = items.find(i => i.sourceName === 'HymnFlow: Next Verse');
    for (let i = 0; i < 40 && next.sceneItemEnabled; i++) await dock.sleep(50);
    assert.equal(next.sceneItemEnabled, false, 'switched back off so the next press fires again');

    await dock.eval("document.getElementById('btnHotkeyRemove').click()");
    await dock.waitFor("/Removed|Quitado/.test(document.getElementById('hotkeySceneStatus').textContent)");
    assert.equal(obs.scenes.has('HymnFlow Hotkeys'), false);
  });

  const failed = await suite.run();
  for (const b of [dockBrowser, phoneBrowser, stageBrowser]) await b.close();
  await obs.close(); await server.close();
  process.exit(failed ? 1 : 0);
})();

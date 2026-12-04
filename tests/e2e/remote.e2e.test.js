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

  // A tiny two-book Bible, loaded into the dock for the remote tests below.
  const loadFixtures = () => dock.eval(`(async () => {
    const long = Array.from({ length: 80 }, () => 'word').join(' ');
    await window.HymnFlowBibleLookup.importParsed({
      GEN: { name: 'Genesis', chapters: [null, [null, 'In the beginning.']] },
      JHN: { name: 'John', chapters: [null, [null], [null], [null, 'One ' + long, 'Two ' + long, 'Three <b>bold</b> ' + long]] },
    }, 'TEST');
    window.HymnFlowBibleLookup.setActiveTranslation('TEST');
  })()`);

  const tap = (page, selector) => page.eval(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const typeRef = (value) => phone.eval(`(() => { const i = document.getElementById('bibleRef'); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event('input')); })()`);
  const overlaySlide = async () => JSON.parse(await dock.eval("localStorage.getItem('hymnflow-textslide-command') || '{}'"));
  const slideIs = (expression) => `(() => { const s = JSON.parse(localStorage.getItem('hymnflow-textslide-command') || '{}'); return ${expression}; })()`;

  suite.test('Bible: a look-up previews on the phone only; "show" puts it live; pages work', async () => {
    await loadFixtures();
    const before = await overlaySlide();
    await phone.eval("document.getElementById('biblePanel').open = true");
    await typeRef('John 3:1-3');
    assert.equal(await phone.eval("document.getElementById('btnShowVerse').disabled"), true, 'nothing to show before a look-up');
    await tap(phone, '#btnLookup');
    await phone.waitFor("!document.getElementById('bibleResult').hidden");
    assert.equal(await phone.eval("document.getElementById('bibleResultRef').textContent"), 'John 3:1-3 (TEST)');
    assert.match(await phone.eval("document.getElementById('bibleResultText').textContent"), /<b>bold<\/b>/, 'verse text is shown as text, not markup');
    assert.deepEqual(await overlaySlide(), before, 'a look-up changes nothing on screen');
    assert.equal(await dock.eval("document.getElementById('qsRef').value"), '', "nor the operator's Quick Scripture box");

    await tap(phone, '#btnShowVerse');
    await dock.waitFor(slideIs("(s.reference || '').startsWith('John 3')"));
    await phone.waitFor("!document.getElementById('biblePages').hidden");
    const first = (await overlaySlide()).lines.join(' ');
    await tap(phone, '#btnBibleNext');
    await phone.waitFor("/ 2 /.test(document.getElementById('biblePageInfo').textContent)");
    assert.notEqual((await overlaySlide()).lines.join(' '), first);

    // once blanked, a stray page tap must not bring the passage back
    await tap(phone, '[data-action="blank"]');
    await phone.waitFor("document.getElementById('biblePages').hidden");
    await tap(phone, '#btnBibleNext');
    obs.broadcast({ source: 'hymnflow', action: 'scripture_verse', step: 1 });
    await dock.sleep(500);
    assert.equal((await overlaySlide()).type, 'hide');
  });

  suite.test('Bible: "Verse" steps through the passage and on to the neighbouring verses, across books', async () => {
    const shown = (ref, start) => dock.waitFor(slideIs(`s.reference === ${JSON.stringify(ref)} && (s.lines || []).join(' ').startsWith(${JSON.stringify(start)})`));
    const hymnCommand = () => dock.eval("localStorage.getItem('hymnflow-lowerthird-command')");
    await typeRef('John 3:1-2');
    await tap(phone, '#btnLookup');
    await phone.waitFor("!document.getElementById('btnShowVerse').disabled");
    await tap(phone, '#btnShowVerse');
    await shown('John 3:1-2', '1 One');
    await phone.waitFor("!document.getElementById('biblePages').hidden");
    const hymnBefore = await hymnCommand();

    // through the passage first, then past its end to the following verse
    await tap(phone, '#btnBibleNext');
    await shown('John 3:1-2', '2 Two');
    await tap(phone, '#btnBibleNext');
    await shown('John 3:3', 'Three');
    await phone.waitFor("document.getElementById('nowTitle').textContent === 'John 3:3'");

    // the end of this Bible: nothing changes
    const last = (await overlaySlide()).timestamp;
    await tap(phone, '#btnBibleNext');
    await dock.sleep(500);
    assert.equal((await overlaySlide()).timestamp, last);

    // while scripture is on screen the big Verse buttons step it too, and the hymn stays away
    await tap(phone, '[data-action="prev_verse"]');
    await shown('John 3:2', 'Two');
    await tap(phone, '#btnBiblePrev');
    await shown('John 3:1', 'One');
    await tap(phone, '#btnBiblePrev');          // back over two empty chapters into the book before
    await shown('Genesis 1:1', 'In the beginning.');
    await tap(phone, '[data-action="next_verse"]');
    await shown('John 3:1', 'One');
    assert.equal(await hymnCommand(), hymnBefore, 'the hymn was never sent over the scripture');

    for (const step of [0, 2, '1', null]) obs.broadcast({ source: 'hymnflow', action: 'scripture_verse', step });
    await dock.sleep(500);
    assert.equal((await overlaySlide()).reference, 'John 3:1');

    // with the scripture blanked, the big buttons belong to the hymn again
    await tap(phone, '[data-action="blank"]');
    await phone.waitFor("document.getElementById('biblePages').hidden");
    const verse = await dock.eval("document.getElementById('verseInfo').textContent");
    await tap(phone, '[data-action="prev_verse"]');
    await dock.waitFor(`document.getElementById('verseInfo').textContent !== ${JSON.stringify(verse)}`);
    assert.equal((await overlaySlide()).type, 'hide');
  });

  suite.test('saving a setting (or switching tab) never puts the hymn back over a scripture', async () => {
    await dock.eval("document.getElementById('tab-btn-style').click()");    // any pending save settles first
    await dock.sleep(500);
    await typeRef('John 3:1');
    await tap(phone, '#btnLookup');
    await phone.waitFor("!document.getElementById('btnShowVerse').disabled");
    if (!(await phone.eval("document.getElementById('btnDisplay').classList.contains('on')"))) {
      await tap(phone, '[data-action="toggle_display"]');
      await phone.waitFor("document.getElementById('btnDisplay').classList.contains('on')");
    }
    // switch tab (which saves settings 300 ms later) and show the scripture at once
    await dock.eval("document.getElementById('tab-btn-live').click()");
    await tap(phone, '#btnShowVerse');
    await dock.waitFor(slideIs("(s.reference || '') === 'John 3:1'"));
    await dock.sleep(700);
    const hymnAt = await dock.eval("JSON.parse(localStorage.getItem('hymnflow-lowerthird-command')).timestamp");
    assert.ok(hymnAt < (await overlaySlide()).timestamp, 'the scripture is still the newest thing sent to the overlay');
  });

  suite.test('Bible: a bad reference shows an error and disables "show"', async () => {
    await typeRef('Nowhere 99:99');
    await tap(phone, '#btnLookup');
    await phone.waitFor("!document.getElementById('bibleError').hidden");
    assert.equal(await phone.eval("document.getElementById('btnShowVerse').disabled"), true);
    assert.equal(await phone.eval("document.getElementById('bibleResult').hidden"), true);
  });

  suite.test('service: the phone lists the items and jumps to the one tapped; stale requests are ignored', async () => {
    await dock.eval(`(() => {
      const hymns = JSON.parse(localStorage.getItem('hymnflow-hymns'));
      localStorage.setItem('hymnflow-services', JSON.stringify([{ id: 'svc-1', name: 'Sunday', items: [
        { type: 'hymn', hymnId: hymns[0].id }, { type: 'announce', label: 'Notices', text: 'Welcome' },
        { type: 'divider', label: 'Sermon' }, { type: 'hymn', hymnId: hymns[1].id } ] }]));
    })()`);
    await dock.goto(dockUrl);
    await dock.waitFor(`document.querySelector('#servicesList button[data-act="selectService"]')`);
    await tap(dock, '#servicesList button[data-act="selectService"]');
    await phone.waitFor("document.querySelectorAll('#serviceList .item').length === 4");
    const secondHymn = await dock.eval("JSON.parse(localStorage.getItem('hymnflow-hymns'))[1].title");
    await phone.eval("document.getElementById('servicePanel').open = true; document.querySelectorAll('#serviceList .item')[3].click()");
    await phone.waitFor(`document.getElementById('nowTitle').textContent === ${JSON.stringify(secondHymn)}`);
    await phone.waitFor("document.querySelectorAll('#serviceList .item')[3].getAttribute('aria-current') === 'true'");

    obs.broadcast({ source: 'hymnflow', action: 'goto_item', index: 1, label: 'Something else' });
    obs.broadcast({ source: 'hymnflow', action: 'goto_item', index: 99, label: 'Notices' });
    obs.broadcast({ source: 'hymnflow', action: 'goto_item', index: '1', label: 'Notices' });
    await dock.sleep(500);
    assert.notEqual((await overlaySlide()).type, 'textslide', 'stale or malformed requests change nothing');
    await phone.eval("document.querySelectorAll('#serviceList .item')[1].click()");
    await dock.waitFor(slideIs("(s.lines || []).join() === 'Welcome'"));
  });

  suite.test('saved services: the phone lists them and loads one without changing the screen', async () => {
    await dock.eval(`(() => {
      const services = JSON.parse(localStorage.getItem('hymnflow-services'));
      services.push({ id: 'svc-2', name: 'Midweek <img src=x>', items: [{ type: 'announce', label: 'Prayer', text: 'Pray' }] });
      localStorage.setItem('hymnflow-services', JSON.stringify(services));
    })()`);
    await dock.goto(dockUrl);
    await dock.waitFor("document.getElementById('hotkeyChip').classList.contains('on')");
    await phone.eval("(() => { const d = document.getElementById('servicePanel'); d.open = false; })()");
    await dock.sleep(200);
    await phone.eval("document.getElementById('servicePanel').open = true");
    await phone.waitFor("document.querySelectorAll('#savedServices .item').length === 2");
    assert.equal(await phone.eval("document.querySelectorAll('#savedServices img').length"), 0, 'names are text, not markup');
    assert.match(await phone.eval("document.querySelector('#savedServices .item small').textContent"), /4/);

    const screen = () => dock.eval("localStorage.getItem('hymnflow-lowerthird-command') + localStorage.getItem('hymnflow-textslide-command')");
    const before = await screen();
    await phone.eval("document.querySelectorAll('#savedServices .item')[1].click()");
    await phone.waitFor("document.querySelectorAll('#serviceList .item').length === 1 && /Prayer/.test(document.getElementById('serviceList').textContent)");
    await phone.waitFor("document.querySelectorAll('#savedServices .item')[1].getAttribute('aria-current') === 'true'");
    assert.equal(await screen(), before, 'loading a service shows nothing');

    // loading the loaded service again keeps the place in it
    await phone.eval("document.querySelector('#serviceList .item').click()");
    await phone.waitFor("document.querySelector('#serviceList .item').getAttribute('aria-current') === 'true'");
    await phone.eval("document.querySelectorAll('#savedServices .item')[1].click()");
    obs.broadcast({ source: 'hymnflow', action: 'service_select', id: 'no-such-service' });
    obs.broadcast({ source: 'hymnflow', action: 'service_select', id: { toString: 'x' } });
    await dock.sleep(500);
    assert.equal(await phone.eval("document.querySelector('#serviceList .item').getAttribute('aria-current')"), 'true');
  });

  suite.test('songs: the phone searches the library and loads the song tapped, with no service needed', async () => {
    // 25 extra songs, one with markup in its title, and no service loaded after the reload
    await dock.eval(`(() => {
      const hymns = JSON.parse(localStorage.getItem('hymnflow-hymns'));
      for (let i = 1; i <= 25; i++) hymns.push({ id: 'extra_' + i, title: i === 12 ? 'Zion <img src=x> Song' : 'Zion Song ' + i, author: 'Tester', verses: ['Line ' + i], metadata: { number: i, sourceAbbr: 'TS' } });
      localStorage.setItem('hymnflow-hymns', JSON.stringify(hymns));
    })()`);
    await dock.goto(dockUrl);
    await dock.waitFor("document.getElementById('hotkeyChip').classList.contains('on')");
    await dock.waitFor("document.querySelectorAll('#hymnList .list-item').length >= 28");
    const search = (q) => phone.eval(`(() => { document.getElementById('songPanel').open = true; const i = document.getElementById('songQuery'); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input')); })()`);
    const titles = () => phone.eval("[...document.querySelectorAll('#songList .item')].map(b => b.firstChild.textContent)");

    // start with a dark screen: while something is live, the remote rightly keeps showing that instead
    await tap(phone, '[data-action="blank"]');
    await phone.waitFor("!document.getElementById('btnDisplay').classList.contains('on')");

    await search('zion');
    await phone.waitFor("document.querySelectorAll('#songList .item').length === 20");
    assert.match(await phone.eval("document.getElementById('songStatus').textContent"), /20.*25|25.*20/);
    assert.equal(await phone.eval("document.querySelectorAll('#songList img').length"), 0, 'titles are text, not markup');
    assert.equal(await dock.eval("document.getElementById('search').value"), '', "the operator's search box is left alone");

    await search('12');
    await phone.waitFor("(document.querySelector('#songList .item')?.firstChild.textContent || '').startsWith('TS 12 ')");
    await search('TS 7');
    await phone.waitFor("(document.querySelector('#songList .item')?.firstChild.textContent || '').startsWith('TS 7 ')");
    assert.deepEqual(await titles(), ['TS 7 · Zion Song 7']);
    await tap(phone, '#songList .item');
    await phone.waitFor("document.getElementById('nowTitle').textContent === 'Zion Song 7'");
    await phone.waitFor("document.querySelector('#songList .item').getAttribute('aria-current') === 'true'");
    assert.match(await dock.eval("document.getElementById('currentTitle').textContent"), /Zion Song 7/);

    // with Display on, tapping a song puts it on screen
    if (!(await phone.eval("document.getElementById('btnDisplay').classList.contains('on')"))) {
      await tap(phone, '[data-action="toggle_display"]');
      await phone.waitFor("document.getElementById('btnDisplay').classList.contains('on')");
    }
    await search('amazing');
    await phone.waitFor("(document.querySelector('#songList .item')?.firstChild.textContent || '').includes('Amazing Grace')");
    await tap(phone, '#songList .item');
    await dock.waitFor("JSON.parse(localStorage.getItem('hymnflow-lowerthird-command')).title === 'Amazing Grace'");

    obs.broadcast({ source: 'hymnflow', action: 'hymn_select', id: 'no-such-song' });
    obs.broadcast({ source: 'hymnflow', action: 'hymn_select', id: { toString: 'x' } });
    await dock.sleep(500);
    assert.match(await dock.eval("document.getElementById('currentTitle').textContent"), /Amazing Grace/);

    await search('qqqqzz');
    await phone.waitFor("!document.getElementById('songStatus').hidden && document.querySelectorAll('#songList .item').length === 0");
    await search('');
    await phone.waitFor("document.getElementById('songStatus').hidden");
  });

  suite.test("stage: the operator's message and timers appear, survive a dock reload, and never reach the overlay", async () => {
    await stage.goto(server.url + '/stage/index.html');
    await stage.waitFor("!!document.querySelector('#current .ln')");   // the announcement from the test above
    const overlays = "localStorage.getItem('hymnflow-lowerthird-command') + localStorage.getItem('hymnflow-textslide-command')";
    const overlayBefore = await dock.eval(overlays);
    await dock.eval("document.getElementById('stageExtrasPanel').open = true; document.getElementById('stageNoteInput').value = 'Repeat <chorus> twice'");
    await tap(dock, '#btnStageNoteSend');
    await stage.waitFor("!document.getElementById('note').hidden");
    assert.equal(await stage.eval("document.getElementById('note').textContent"), 'Repeat <chorus> twice');
    assert.equal(await dock.eval(overlays), overlayBefore);

    await dock.eval("document.getElementById('stageTimerMinutes').value = '10'");
    await tap(dock, '#btnStageCountdown');
    await stage.waitFor("/^(10:00|9:5\\d)$/.test(document.getElementById('timer').textContent)");

    await dock.goto(dockUrl);    // a dock reload keeps both
    await dock.waitFor("document.getElementById('hotkeyChip').classList.contains('on')");
    await stage.goto(server.url + '/stage/index.html');
    await stage.waitFor("!document.getElementById('note').hidden && /^(10:00|9:\\d\\d)$/.test(document.getElementById('timer').textContent)");

    // an overdue countdown counts upwards in the warning style
    await dock.eval("localStorage.setItem('hymnflow-stage-extras', JSON.stringify({ note: '', timer: { mode: 'down', at: Date.now() - 65000 } }))");
    await dock.goto(dockUrl);
    await stage.waitFor("/^\\+1:\\d\\d$/.test(document.getElementById('timer').textContent)");
    assert.equal(await stage.eval("document.getElementById('timer').classList.contains('over')"), true);
    assert.equal(await stage.eval("document.getElementById('note').hidden"), true);

    await dock.eval("document.getElementById('stageExtrasPanel').open = true");
    await tap(dock, '#btnStageStopwatch');
    await stage.waitFor("/^0:0\\d$/.test(document.getElementById('timer').textContent)");
    await tap(dock, '#btnStageTimerStop');
    await stage.waitFor("document.getElementById('timer').hidden");
    for (const page of [stage, phone, dock]) {
      assert.deepEqual(page.errors, [], page.errors.join(' | '));
      assert.deepEqual(page.violations, [], page.violations.join(' | '));
    }
  });

  suite.test('separate scripture overlay: the Bible panel steps it while the Verse buttons stay with the hymn', async () => {
    const onLayer = async () => JSON.parse(await dock.eval("localStorage.getItem('hymnflow-scripture-command') || '{}'"));
    await loadFixtures();
    await dock.eval("(() => { const s = document.getElementById('scriptureTarget'); s.value = 'separate'; s.dispatchEvent(new Event('change')); })()");
    await dock.eval("document.getElementById('btnBlank').click(); [...document.querySelectorAll('#hymnList .list-item')].find((e) => e.textContent.includes('Amazing Grace')).click(); document.getElementById('displayToggle').click()");
    await phone.waitFor("document.getElementById('nowTitle').textContent === 'Amazing Grace'");
    await phone.eval("document.getElementById('biblePanel').open = true");
    await typeRef('John 3:1-2');
    await tap(phone, '#btnLookup');
    await phone.waitFor("!document.getElementById('btnShowVerse').disabled");
    await tap(phone, '#btnShowVerse');
    await phone.waitFor("!document.getElementById('biblePages').hidden && /John 3:1-2/.test(document.getElementById('nowMeta').textContent)");
    assert.equal(await phone.eval("document.getElementById('nowTitle').textContent"), 'Amazing Grace');
    await stage.goto(server.url + '/stage/index.html');
    await stage.waitFor("!document.getElementById('layer').hidden && /John 3:1-2/.test(document.getElementById('layerRef').textContent)");
    assert.equal(await stage.eval("document.getElementById('title').textContent"), 'Amazing Grace');

    // the big Verse button moves the hymn and leaves the passage alone
    const passage = (await onLayer()).lines.join(' ');
    const verse = await dock.eval("document.getElementById('verseInfo').textContent");
    await tap(phone, '[data-action="next_verse"]');
    await dock.waitFor(`document.getElementById('verseInfo').textContent !== ${JSON.stringify(verse)}`);
    assert.equal((await onLayer()).lines.join(' '), passage);

    // the Bible panel's button moves the passage
    await tap(phone, '#btnBibleNext');
    await dock.waitFor(`(JSON.parse(localStorage.getItem('hymnflow-scripture-command')).lines || []).join(' ') !== ${JSON.stringify(passage)}`);

    // with the hymn off, the passage is what is live
    await tap(phone, '[data-action="toggle_display"]');
    await phone.waitFor("document.getElementById('nowTitle').textContent.startsWith('John 3')");
    await stage.waitFor("document.getElementById('layer').hidden && document.getElementById('title').textContent.startsWith('John 3')");

    await tap(phone, '[data-action="blank"]');
    await phone.waitFor("document.getElementById('biblePages').hidden");
    obs.broadcast({ source: 'hymnflow', action: 'scripture_verse', step: 1 });
    await dock.sleep(500);
    assert.equal((await onLayer()).type, 'hide');
    for (const page of [stage, phone, dock]) {
      assert.deepEqual(page.errors, [], page.errors.join(' | '));
      assert.deepEqual(page.violations, [], page.violations.join(' | '));
    }
  });

  suite.test('separate scripture overlay: the phone hides and shows it without touching the hymn', async () => {
    const layerType = "JSON.parse(localStorage.getItem('hymnflow-scripture-command')).type";
    const button = "document.getElementById('btnLayer')";
    const hymnOn = "document.getElementById('displayToggle').checked";
    // blanked by the test before: the dock still holds the passage, so the phone offers it
    await phone.waitFor(`!${button}.hidden && /^Mostrar escritura · John 3/.test(${button}.textContent)`);
    await tap(phone, '[data-action="toggle_display"]');
    await dock.waitFor(hymnOn);
    await tap(phone, '#btnLayer');
    await dock.waitFor(`${layerType} === 'scripture'`);
    await phone.waitFor(`/^Ocultar escritura/.test(${button}.textContent)`);
    await tap(phone, '#btnLayer');
    await dock.waitFor(`${layerType} === 'hide'`);
    await phone.waitFor(`/^Mostrar escritura/.test(${button}.textContent)`);
    assert.equal(await dock.eval(hymnOn), true);
    assert.equal(await phone.eval("document.getElementById('nowTitle').textContent"), 'Amazing Grace');

    // after Emergency Clear there is nothing to bring back, even for a stale tap
    await tap(phone, '[data-action="clear"]');
    await phone.waitFor(`${button}.hidden && getComputedStyle(${button}).display === 'none'`);
    obs.broadcast({ source: 'hymnflow', action: 'layer_show' });
    await dock.sleep(500);
    assert.equal(await dock.eval(layerType), 'hide');

    // with scripture on the main overlay the button never appears
    await tap(phone, '#btnShowVerse');
    await phone.waitFor(`!${button}.hidden`);
    await dock.eval("(() => { const s = document.getElementById('scriptureTarget'); s.value = 'main'; s.dispatchEvent(new Event('change')); })()");
    await phone.waitFor(`${button}.hidden`);
    for (const page of [phone, dock]) {
      assert.deepEqual(page.errors, [], page.errors.join(' | '));
      assert.deepEqual(page.violations, [], page.violations.join(' | '));
    }
  });

  const failed = await suite.run();
  for (const b of [dockBrowser, phoneBrowser, stageBrowser]) await b.close();
  await obs.close(); await server.close();
  process.exit(failed ? 1 : 0);
})();

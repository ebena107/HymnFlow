// The separate scripture overlay, driven from the dock in a real headless browser.
const assert = require('node:assert');
const H = require('./harness');

H.requireBrowserOrSkip();

(async () => {
  const server = await H.startServer();
  const browser = await H.launchBrowser();
  const suite = H.createSuite('scripture overlay e2e');

  // A dock and both overlays in one browser, so they share storage as they do inside OBS.
  async function fresh({ separate = true } = {}) {
    await browser.closePages();
    const dock = await browser.newPage();
    await dock.goto(server.url + '/obs-setup.html');
    await dock.eval(`localStorage.clear(); ${separate ? "localStorage.setItem('hymnflow-dock-settings', JSON.stringify({ scriptureTarget: 'separate', animation: 'none' }))" : ''}`);
    const main = await browser.newPage();
    await main.goto(server.url + '/obs-overlay/index.html');
    const layer = await browser.newPage();
    await layer.goto(server.url + '/obs-overlay/scripture.html');
    await dock.goto(server.url + '/obs-dock/index.html');
    await dock.waitFor("document.querySelectorAll('#hymnList .list-item').length >= 3 && window.HymnFlowBibleLookup");
    return { dock, main, layer };
  }
  const click = (page, id) => page.eval(`document.getElementById('${id}').click()`);
  const stored = async (page, key) => JSON.parse(await page.eval(`localStorage.getItem('${key}') || 'null'`));
  const layerCmd = (page) => stored(page, 'hymnflow-scripture-command');
  const quick = (dock, ref, text) => dock.eval(`(() => {
    document.getElementById('qsRef').value = ${JSON.stringify(ref)};
    document.getElementById('qsText').value = ${JSON.stringify(text)};
    document.getElementById('btnQsDisplay').click();
  })()`);
  const choose = (dock, id, value) => dock.eval(`(() => { const s = document.getElementById('${id}'); s.value = '${value}'; s.dispatchEvent(new Event('change')); })()`);
  const showHymn = (dock) => dock.eval("document.querySelector('#hymnList .list-item').click(); document.getElementById('displayToggle').click()");
  const layerUp = "!document.getElementById('scripture').classList.contains('hidden')";
  const mainUp = "document.getElementById('overlay').classList.contains('visible')";
  const clean = (...pages) => pages.forEach((p) => {
    assert.deepEqual(p.errors, [], 'page errors: ' + p.errors.join(' | '));
    assert.deepEqual(p.violations, [], 'CSP violations: ' + p.violations.join(' | '));
  });

  suite.test('scripture and hymn are independent layers', async () => {
    const { dock, main, layer } = await fresh();
    await quick(dock, 'Romans 8:32 (KJV)', 'He that spared <img src=x> not');
    await layer.waitFor(layerUp);
    assert.equal(await layer.eval("document.getElementById('reference').textContent"), 'Romans 8:32');
    assert.equal(await layer.eval("document.getElementById('translation').textContent"), 'KJV');
    assert.equal(await layer.eval("document.getElementById('verse').textContent"), 'He that spared <img src=x> not');
    assert.equal(await layer.eval("document.querySelectorAll('#verse *').length"), 0, 'verse text is never markup');
    assert.equal(await stored(dock, 'hymnflow-textslide-command'), null, 'nothing went to the main overlay');

    await showHymn(dock);
    await main.waitFor(mainUp);
    await click(dock, 'displayToggle');
    await main.waitFor("!(" + mainUp + ")");
    assert.equal(await layer.eval(layerUp), true, 'the hymn going off leaves the scripture up');

    await click(dock, 'displayToggle');
    await main.waitFor(mainUp);
    await click(dock, 'btnScHide');
    await layer.waitFor("document.getElementById('scripture').classList.contains('hidden')");
    assert.equal(await main.eval(mainUp), true, 'hiding the scripture leaves the hymn up');
    assert.equal(await dock.eval("document.getElementById('btnScHide').disabled"), true);
    await click(dock, 'btnScShow');
    await layer.waitFor(layerUp);

    await click(dock, 'btnQsClear');
    await layer.waitFor("document.getElementById('scripture').classList.contains('hidden')");
    assert.equal(await main.eval(mainUp), true);
    clean(dock, main, layer);
  });

  suite.test('Blank and Emergency Clear take both layers down; Restore does not revive a hidden one', async () => {
    const { dock, main, layer } = await fresh();
    await showHymn(dock);
    await quick(dock, 'John 3:16', 'For God so loved the world');
    await layer.waitFor(layerUp);
    await click(dock, 'btnBlank');
    await layer.waitFor("document.getElementById('scripture').classList.contains('hidden')");
    await main.waitFor("!(" + mainUp + ")");
    await click(dock, 'btnRestore');
    await layer.waitFor(layerUp);
    await main.waitFor(mainUp);

    await click(dock, 'btnScHide');
    await click(dock, 'btnBlank');
    await click(dock, 'btnRestore');
    await main.waitFor(mainUp);
    assert.equal((await layerCmd(dock)).type, 'hide');

    await click(dock, 'btnScShow');
    await layer.waitFor(layerUp);
    await click(dock, 'btnClear');
    await layer.waitFor("document.getElementById('scripture').classList.contains('hidden')");
    clean(dock, main, layer);
  });

  suite.test('templates, alignment and position apply to the verse on screen, and survive a reload', async () => {
    const { dock, layer } = await fresh();
    await quick(dock, 'John 3:16', 'For God so loved the world');
    await layer.waitFor(layerUp);
    const refShown = "getComputedStyle(document.getElementById('refBar')).display !== 'none'";
    for (const template of ['classic', 'full', 'split', 'compact']) {
      await choose(dock, 'scriptureTemplate', template);
      await layer.waitFor(`document.getElementById('scripture').classList.contains('${template}')`);
      assert.equal(await layer.eval(refShown), template !== 'compact', template);
      assert.equal(await layer.eval("(() => { const r = document.getElementById('scripture').getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; })()"), true, template + ' stays on screen');
    }
    await choose(dock, 'scriptureAlign', 'center');
    await choose(dock, 'scriptureLayerPosition', 'top');
    await layer.waitFor("document.getElementById('scripture').classList.contains('align-center') && document.getElementById('scripture').classList.contains('top')");
    await layer.goto(server.url + '/obs-overlay/scripture.html');
    await layer.waitFor(layerUp);
    assert.equal(await layer.eval("document.getElementById('verse').textContent"), 'For God so loved the world');

    // restyling a hidden layer leaves it hidden
    await click(dock, 'btnScHide');
    await choose(dock, 'scriptureTemplate', 'classic');
    await dock.sleep(500);
    assert.equal((await layerCmd(dock)).type, 'hide');
    clean(dock, layer);
  });

  suite.test('switching the target moves the verse on screen; the default stays the main overlay', async () => {
    const { dock, main, layer } = await fresh({ separate: false });
    assert.equal(await dock.eval("document.getElementById('scLayerRow').hidden"), true);
    await quick(dock, 'John 3:16', 'For God so loved the world');
    await main.waitFor(mainUp);
    assert.equal(await layerCmd(dock), null);

    await choose(dock, 'scriptureTarget', 'separate');
    await layer.waitFor(layerUp);
    await main.waitFor("!(" + mainUp + ")");
    assert.equal(await dock.eval("document.getElementById('scLayerRow').hidden"), false);

    await choose(dock, 'scriptureTarget', 'main');
    await layer.waitFor("document.getElementById('scripture').classList.contains('hidden')");
    await main.waitFor(mainUp);
    clean(dock, main, layer);
  });

  suite.test('long passages are split into pages that suit a lower third', async () => {
    const { dock, layer } = await fresh();
    await quick(dock, 'Psalm 119', Array(120).fill('blessed').join(' '));
    await layer.waitFor(layerUp);
    const page = (await layerCmd(dock)).lines.join(' ');
    assert.ok(page.length <= 260, 'page of ' + page.length + ' characters');
    assert.match(await dock.eval("document.getElementById('qsChunkInfo').textContent"), /^1\/\d+$/);
    await click(dock, 'btnQsNext');
    await layer.waitFor(layerUp);
    assert.equal(await layer.eval("document.getElementById('scripture').offsetHeight <= innerHeight * 0.45"), true);
    clean(dock, layer);
  });

  // Gives the dock's picture chooser a file, the way a click on it would.
  const chooseLogo = (dock, { name = 'logo.png', type = 'image/png', size = 0 } = {}) => dock.eval(`(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 300;
    const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 300); g.fillStyle = '#c00'; g.fillRect(300, 50, 300, 200);
    const blob = ${size ? `new Blob([new Uint8Array(${size})], { type: ${JSON.stringify(type)} })` : "await new Promise((r) => canvas.toBlob(r, 'image/png'))"};
    const dt = new DataTransfer(); dt.items.add(new File([blob], ${JSON.stringify(name)}, { type: ${JSON.stringify(type)} }));
    const input = document.getElementById('scriptureLogoFile'); input.files = dt.files; input.dispatchEvent(new Event('change'));
  })()`);
  const logoStored = (dock) => dock.eval("localStorage.getItem('hymnflow-scripture-logo')");
  const logoBox = "(() => { const l = document.getElementById('logo'); const r = l.getBoundingClientRect(); const b = document.getElementById('scripture').getBoundingClientRect(); return { hidden: l.hidden, w: Math.round(r.width), h: Math.round(r.height), sh: Math.round(b.height), left: r.left, sleft: b.left }; })()";

  suite.test('a logo or picture sits beside the verse, in every template, and can be moved, resized and removed', async () => {
    const { dock, layer } = await fresh();
    await quick(dock, 'John 3:16', 'For God so loved the world');
    await layer.waitFor(layerUp);
    assert.equal((await layer.eval(logoBox)).hidden, true, 'no logo until one is chosen');

    await chooseLogo(dock);
    await layer.waitFor("!document.getElementById('logo').hidden");
    const stored = await logoStored(dock);
    assert.match(stored, /^data:image\/png;base64,/);
    assert.ok(stored.length < 400000, 'a large picture is scaled down before it is stored');
    assert.equal(await dock.eval("document.getElementById('scriptureLogo').checked"), true);
    await layer.waitFor("document.getElementById('logoImg').complete && document.getElementById('logoImg').naturalWidth > 0");
    assert.ok(await layer.eval("Math.max(document.getElementById('logoImg').naturalWidth, document.getElementById('logoImg').naturalHeight) <= 600"), 'scaled to at most 600 px');

    for (const template of ['classic', 'full', 'compact', 'split']) {
      await choose(dock, 'scriptureTemplate', template);
      await layer.waitFor(`document.getElementById('scripture').classList.contains('${template}')`);
      const box = await layer.eval(logoBox);
      assert.equal(box.hidden, false, template);
      assert.equal(box.w, 120, template);
      assert.ok(box.h >= 60, template + ' logo tile has height');
      assert.ok(box.left - box.sleft < 5, template + ': logo on the left edge');
    }

    await choose(dock, 'scriptureTemplate', 'classic');
    await choose(dock, 'scriptureLogoSide', 'right');
    await dock.eval("(() => { const r = document.getElementById('scriptureLogoSize'); r.value = '200'; r.dispatchEvent(new Event('input')); })()");
    await layer.waitFor("document.getElementById('scripture').classList.contains('logo-right') && document.getElementById('logo').getBoundingClientRect().width === 200");
    assert.ok((await layer.eval(logoBox)).left > 400, 'now on the right');

    // switching it off keeps the picture; the verse stays up
    await dock.eval("document.getElementById('scriptureLogo').click()");
    await layer.waitFor("document.getElementById('logo').hidden");
    assert.equal(await layer.eval(layerUp), true);
    await dock.eval("document.getElementById('scriptureLogo').click()");
    await layer.waitFor("!document.getElementById('logo').hidden");

    await layer.goto(server.url + '/obs-overlay/scripture.html');
    await layer.waitFor("!document.getElementById('logo').hidden");   // OBS reloading the source keeps it

    await click(dock, 'btnLogoRemove');
    await layer.waitFor("document.getElementById('logo').hidden");
    assert.equal(await logoStored(dock), null);
    clean(dock, layer);
  });

  suite.test('a logo that is not a picture, or is too large, is refused and nothing is stored', async () => {
    const { dock, layer } = await fresh();
    await chooseLogo(dock, { name: 'notes.txt', type: 'text/plain', size: 10 });
    await dock.waitFor("/PNG, JPG/.test(document.body.innerText)");
    assert.equal(await logoStored(dock), null);
    await chooseLogo(dock, { name: 'huge.png', type: 'image/png', size: 1600000 });
    await dock.waitFor("/too large/.test(document.body.innerText)");
    assert.equal(await logoStored(dock), null);
    // something that only claims to be a picture never reaches the overlay
    await dock.eval("localStorage.setItem('hymnflow-scripture-logo', 'data:text/html;base64,PHNjcmlwdD4=')");
    await quick(dock, 'John 3:16', 'For God so loved the world');
    await dock.eval("(() => { const c = document.getElementById('scriptureLogo'); c.disabled = false; c.checked = true; c.dispatchEvent(new Event('change')); })()");
    await layer.waitFor(layerUp);
    await dock.sleep(400);
    assert.equal((await layer.eval(logoBox)).hidden, true);
    clean(dock, layer);
  });

  const failed = await suite.run();
  await browser.close();
  await server.close();
  process.exit(failed ? 1 : 0);
})();

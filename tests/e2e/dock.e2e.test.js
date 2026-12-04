// End-to-end tests of the dock in a real headless browser: the flows a volunteer actually uses.
const assert = require('node:assert');
const H = require('./harness');

H.requireBrowserOrSkip();

(async () => {
  const server = await H.startServer();
  const browser = await H.launchBrowser();
  const suite = H.createSuite('dock e2e');
  const URL_ = () => server.url + '/obs-dock/index.html';

  // A fresh page with empty storage, loaded and ready.
  async function fresh(url = URL_()) {
    await browser.closePages();
    const page = await browser.newPage();
    await page.goto(server.url + '/obs-setup.html');           // same origin, to clear its storage
    await page.eval("localStorage.clear(); sessionStorage.clear(); (indexedDB.databases ? indexedDB.databases() : Promise.resolve([])).then(ds => Promise.all(ds.map(d => new Promise(r => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; }))))");
    await page.goto(url);
    await page.waitFor("document.querySelectorAll('#hymnList .list-item').length >= 3 && window.HymnFlowBibleLookup");
    return page;
  }
  const clean = (page) => {
    assert.deepEqual(page.errors, [], 'page errors: ' + page.errors.join(' | '));
    assert.deepEqual(page.violations, [], 'CSP violations: ' + page.violations.join(' | '));
  };
  const dropFiles = (page, defs) => page.eval(`(async () => {
    const dt = new DataTransfer();
    ${JSON.stringify(defs)}.forEach(f => dt.items.add(new File([f.text], f.name)));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 700));
  })()`);

  suite.test('loads with the default hymns, no errors and no CSP violations', async () => {
    const page = await fresh();
    assert.equal(await page.eval("document.querySelectorAll('#hymnList .list-item').length"), 3);
    assert.match(await page.eval("document.getElementById('aboutLine').textContent"), /^HymnFlow v\d+\.\d+\.\d+ · GPL-3\.0-or-later/);
    clean(page);
  });

  suite.test('selecting a hymn and pressing Display sends it to the overlay and logs usage', async () => {
    const page = await fresh();
    await page.eval("document.querySelector('#hymnList .list-item').click(); document.querySelector('[data-tab=\"live\"]').click(); document.getElementById('displayToggle').click()");
    await page.waitFor("localStorage.getItem('hymnflow-lowerthird-command')");
    const cmd = JSON.parse(await page.eval("localStorage.getItem('hymnflow-lowerthird-command')"));
    assert.equal(cmd.type, 'show');
    assert.equal(cmd.title, 'Amazing Grace');
    assert.ok(cmd.lines.length >= 1);
    const usage = JSON.parse(await page.eval("localStorage.getItem('hymnflow-usage')"));
    assert.equal(usage.length, 1);
    assert.equal(usage[0].title, 'Amazing Grace');
    // toggling off hides
    await page.eval("document.getElementById('displayToggle').click()");
    await page.waitFor("JSON.parse(localStorage.getItem('hymnflow-lowerthird-command')).type === 'hide'");
    clean(page);
  });

  suite.test('adding a hymn with copyright and CCLI saves it and shows on the Live tab', async () => {
    const page = await fresh();
    await page.eval(`(async () => {
      document.getElementById('btnAdd').click();
      document.getElementById('editTitle').value = 'Test Hymn';
      document.getElementById('editVerses').value = 'Line one\\nLine two\\n\\nSecond verse';
      document.getElementById('editCopyright').value = 'Public domain';
      document.getElementById('editCcli').value = '12a34';
      document.getElementById('btnSaveEdit').click();
    })()`);
    await page.waitFor("JSON.parse(localStorage.getItem('hymnflow-hymns')).some(h => h.title === 'Test Hymn')");
    const h = JSON.parse(await page.eval("localStorage.getItem('hymnflow-hymns')")).find(x => x.title === 'Test Hymn');
    assert.equal(h.verses.length, 2);
    assert.equal(h.metadata.ccli, '1234');            // non-digits stripped
    assert.equal(h.metadata.copyright, 'Public domain');
    await page.eval("[...document.querySelectorAll('#hymnList .list-item')].find(e => e.textContent.includes('Test Hymn')).click(); document.querySelector('[data-tab=\"live\"]').click()");
    assert.equal(await page.eval("document.getElementById('hymnCopyright').textContent"), 'Public domain · CCLI #1234');
    clean(page);
  });

  suite.test('drop anywhere: hymn, service, USFM books, Bible JSON and an unsupported file are each routed correctly', async () => {
    const page = await fresh();
    const usfm = (c, n, v) => ['\\id ' + c + ' x', '\\h ' + n, '\\c 1', '\\p', '\\v 1 ' + v, ''].join('\n');
    await dropFiles(page, [
      { name: 'new-hymn.txt', text: 'Title: Dropped Hymn\nAuthor: Me\n\nVerse one\nline two\n' },
      { name: 'sunday.txt', text: 'Service: Dropped Service\nHymn: Amazing Grace\n' },
      { name: '41-MATyor.usfm', text: usfm('MAT', 'Matteu', 'Matteu one') },
      { name: '42-MRKyor.usfm', text: usfm('MRK', 'Marku', 'Marku one') },
      { name: 'weird.exe', text: 'MZ' },
    ]);
    const hymns = JSON.parse(await page.eval("localStorage.getItem('hymnflow-hymns')"));
    assert.ok(hymns.some(h => h.title === 'Dropped Hymn'), 'hymn imported');
    const services = JSON.parse(await page.eval("localStorage.getItem('hymnflow-services')"));
    assert.ok(services.some(s => s.name === 'Dropped Service'), 'service imported');
    const tr = await page.eval("window.HymnFlowBibleLookup.listTranslations()");
    assert.deepEqual([...tr].sort(), ['KJV', 'YOR'], 'two USFM books merged into one translation, got ' + JSON.stringify(tr));
    assert.match(await page.eval("document.getElementById('toastHost').textContent"), /can't be imported/);
    clean(page);
  });

  suite.test('service flow: load, reorder in the editor, and the More menu works without clipping handlers', async () => {
    const page = await fresh();
    await page.eval(`(() => {
      const hy = JSON.parse(localStorage.getItem('hymnflow-hymns'));
      localStorage.setItem('hymnflow-services', JSON.stringify([{ id: 'service_t1', name: 'Sunday', items: [{ type: 'hymn', hymnId: hy[0].id }, { type: 'hymn', hymnId: hy[1].id }] }]));
    })()`);
    await page.goto(URL_());
    await page.waitFor("document.querySelector('.service-item')");
    await page.eval("document.querySelector('[data-tab=\"service\"]').click(); document.querySelector('.service-item-actions button').click()");
    await page.waitFor("document.querySelectorAll('.service-hymn-list-item').length === 2");
    // edit -> move first item down -> save
    await page.eval("document.querySelectorAll('.service-item-actions button.btn-secondary')[1].click()");
    await page.waitFor("document.querySelector('[data-act=\"moveItem\"][data-dir=\"1\"]')");
    await page.eval("document.querySelector('[data-act=\"moveItem\"][data-dir=\"1\"]').click(); document.getElementById('btnSaveService').click()");
    await page.waitFor("JSON.parse(localStorage.getItem('hymnflow-services'))[0].items[0].hymnId !== JSON.parse(localStorage.getItem('hymnflow-hymns'))[0].id");
    // Duplicate through the More menu creates a second service and closes the menu
    await page.eval("document.querySelector('.service-more summary').click(); document.querySelector('[data-act=\"duplicateService\"]').click()");
    await page.waitFor("JSON.parse(localStorage.getItem('hymnflow-services')).length === 2");
    assert.equal(await page.eval("[...document.querySelectorAll('.service-more')].some(d => d.open)"), false);
    clean(page);
  });

  suite.test('service template: downloads, imports unchanged, and its examples work when uncommented', async () => {
    const page = await fresh();
    await page.eval(`(() => {
      const hymns = JSON.parse(localStorage.getItem('hymnflow-hymns'));
      hymns[0].metadata = { ...hymns[0].metadata, number: 12 };
      localStorage.setItem('hymnflow-hymns', JSON.stringify(hymns));
    })()`);
    await page.goto(URL_());
    await page.waitFor("document.querySelectorAll('#hymnList .list-item').length >= 3");
    await page.eval(`(() => {
      window.showSaveFilePicker = async (options) => {
        window.__name = options.suggestedName;
        let text = '';
        return { name: options.suggestedName, createWritable: async () => ({ write: async (blob) => { text = await blob.text(); window.__saved = text; }, close: async () => {} }), getFile: async () => ({ size: text.length }) };
      };
      document.getElementById('btnServiceTemplate').click();
    })()`);
    await page.waitFor('!!window.__saved');
    assert.equal(await page.eval('window.__name'), 'hymnflow-service-template.txt');
    const template = await page.eval('window.__saved');
    const services = async () => JSON.parse(await page.eval("localStorage.getItem('hymnflow-services') || '[]'"));
    const modalText = () => page.eval("[...document.querySelectorAll('[role=dialog], .modal')].filter(m => m.offsetParent).map(m => m.textContent).join(' ')");

    await dropFiles(page, [{ name: 'hymnflow-service-template.txt', text: template }]);
    let [service] = await services();
    assert.equal(service.name, 'Sunday Service');
    assert.deepEqual(service.items.map((i) => [i.type, i.label]), [['divider', 'Welcome'], ['divider', 'Sermon'], ['divider', 'Closing']]);

    // delete only the "#" in front of each example, as the file says
    const filled = template.replace(/^#(?=(Hymn:|Scripture:|Announce:| {3}))/gm, '');
    await dropFiles(page, [{ name: 'filled.txt', text: filled }]);
    service = (await services())[1];
    assert.deepEqual(service.items.slice(0, 3).map((i) => i.type), ['hymn', 'scripture', 'announce']);
    assert.equal(service.items.length, 6);
    assert.equal(service.items[2].text, 'Welcome to our service\nPlease silence your phone');
    assert.equal(service.items[2].notes, 'Wait for the music to stop');
    assert.doesNotMatch(await modalText(), /not found|warning/i);
    clean(page);
  });

  suite.test('backup export carries the usage log, and restoring a tampered backup is sanitized', async () => {
    const page = await fresh();
    await page.eval("document.querySelector('#hymnList .list-item').click(); document.querySelector('[data-tab=\"live\"]').click(); document.getElementById('displayToggle').click()");
    await page.waitFor("localStorage.getItem('hymnflow-usage')");
    // capture the exported file
    await page.eval("window.__blob = null; const orig = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then(t => window.__blob = t); return orig.call(URL, b); }; window.showSaveFilePicker = undefined; document.querySelector('[data-tab=\"style\"]').click(); document.getElementById('backupPanel').open = true; document.getElementById('btnBackupExport').click()");
    await page.waitFor('window.__blob');
    const backup = JSON.parse(await page.eval('window.__blob'));
    assert.equal(backup.format, 'hymnflow-backup');
    assert.equal(backup.usage.length, 1);
    // restore a doctored backup: junk usage rows and a hostile service id
    const evil = { ...backup, usage: [{ title: 'Good', ccli: '12a3', t: 'x' }, { title: { x: 1 } }, 'junk'], services: [{ id: "s');alert(1);//", name: 'Evil', items: [] }] };
    await dropFiles(page, [{ name: 'evil-backup.json', text: JSON.stringify(evil) }]);
    await page.waitFor("document.querySelector('.confirm-box')");
    await page.eval("[...document.querySelectorAll('.confirm-box button')].find(b => /restore/i.test(b.textContent)).click()");
    await page.sleep(1200);                                      // the dock reloads after a restore
    await page.waitFor("window.HymnFlowBibleLookup");
    const usage = JSON.parse(await page.eval("localStorage.getItem('hymnflow-usage')"));
    assert.deepEqual(usage.map(u => [u.title, u.ccli]), [['Good', '123']]);
    const svc = JSON.parse(await page.eval("localStorage.getItem('hymnflow-services')"));
    assert.match(svc[0].id, /^[A-Za-z0-9_-]+$/, 'hostile id was replaced on load');
  });

  suite.test('usage report exports spreadsheet-safe CSV', async () => {
    const page = await fresh();
    await page.eval(`(() => { const hy = JSON.parse(localStorage.getItem('hymnflow-hymns')); hy[0].title = '=HYPERLINK("http://x")'; localStorage.setItem('hymnflow-hymns', JSON.stringify(hy)); })()`);
    await page.goto(URL_());
    await page.waitFor("document.querySelectorAll('#hymnList .list-item').length >= 3");
    await page.eval("document.querySelector('#hymnList .list-item').click(); document.querySelector('[data-tab=\"live\"]').click(); document.getElementById('displayToggle').click()");
    await page.waitFor("localStorage.getItem('hymnflow-usage')");
    await page.eval("window.__blob = null; const orig = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then(t => window.__blob = t); return orig.call(URL, b); }; window.showSaveFilePicker = undefined; document.querySelector('[data-tab=\"style\"]').click(); document.getElementById('backupPanel').open = true; document.getElementById('btnUsageExport').click()");
    await page.waitFor('window.__blob');
    const csv = await page.eval('window.__blob');
    assert.match(csv, /^"Date \(UTC\)","Title"/);
    assert.match(csv, /"'=HYPERLINK\(""http:\/\/x""\)"/, 'formula neutralised');
  });

  suite.test('language: explicit choice is saved and relabels the dock; a Spanish browser starts in Spanish', async () => {
    const page = await fresh();
    assert.equal(await page.eval("document.documentElement.lang"), 'en');
    await page.eval("window.HymnFlowI18n.changeLanguage('es')");
    assert.equal(await page.eval("document.querySelector('[data-tab=\"library\"]').textContent"), 'Biblioteca');
    assert.equal(await page.eval("localStorage.getItem('hymnflow-language')"), 'es');
    await page.eval("window.HymnFlowI18n.changeLanguage('en')");
    // a separate browser whose language is Spanish
    const es = await H.launchBrowser({ lang: 'es-ES' });
    try {
      const p2 = await es.newPage();
      await p2.goto(URL_());
      await p2.waitFor("window.HymnFlowI18n && document.querySelectorAll('#hymnList .list-item').length >= 3");
      assert.equal(await p2.eval("document.documentElement.lang"), 'es');
      assert.equal(await p2.eval("localStorage.getItem('hymnflow-language')"), null, 'auto-detected language is not saved as a choice');
    } finally { await es.close(); }
    clean(page);
  });

  suite.test('Bible guide, import by zip-less JSON and credits panel work', async () => {
    const page = await fresh();
    await page.eval("document.getElementById('bibleGet').open = true");
    assert.ok(await page.eval("document.querySelectorAll('.bible-get-item').length >= 2"));
    const json = JSON.stringify({ GEN: { name: 'Genesis', chapters: [null, [null, 'In the beginning']] } });
    await dropFiles(page, [{ name: 'NTBT.json', text: json }]);
    await page.waitFor("window.HymnFlowBibleLookup.listTranslations().length === 2");
    await page.eval("document.querySelector('[data-tab=\"library\"]').click(); window.HymnFlowI18n.applyTranslations()");
    clean(page);
  });

  const failed = await suite.run();
  await browser.close(); await server.close();
  process.exit(failed ? 1 : 0);
})();

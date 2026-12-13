// Dependency-free end-to-end test harness: a static file server for public/ and a minimal
// Chrome DevTools Protocol client that drives a real headless Chromium/Chrome/Edge.
//
// If no browser is installed the e2e tests skip (exit 0); set HYMNFLOW_REQUIRE_BROWSER=1
// (CI does) to make a missing browser a failure instead.
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PUBLIC = path.join(__dirname, '..', '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

function findBrowser() {
  const cands = [
    process.env.HYMNFLOW_BROWSER,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean);
  return cands.find(p => fs.existsSync(p)) || null;
}

// Skips (or fails, when required) the whole test file if there is no browser.
function requireBrowserOrSkip() {
  const b = findBrowser();
  if (b) return b;
  if (process.env.HYMNFLOW_REQUIRE_BROWSER === '1') {
    console.error('e2e: no Chrome/Chromium/Edge found but HYMNFLOW_REQUIRE_BROWSER=1');
    process.exit(1);
  }
  console.log('e2e tests skipped (no browser found; set HYMNFLOW_BROWSER to run them)');
  process.exit(0);
}

// public/data/bible-kjv.js is generated and git-ignored, so a fresh checkout (CI) has none and the
// dock's first-run KJV load would 404. Tests stand in a tiny KJV excerpt, so they behave the same
// everywhere; set HYMNFLOW_STUB_KJV=1 to use it even where the real file exists.
const KJV_STUB = 'window.HymnFlowBible = ' + JSON.stringify([
  { abbrev: 'gn', chapters: [['In the beginning God created the heaven and the earth.']] },
  { abbrev: 'jn', chapters: [['In the beginning was the Word.'], ['And the third day there was a marriage in Cana of Galilee.'], ['There was a man of the Pharisees, named Nicodemus.', 'The same came to Jesus by night.', 'Jesus answered and said unto him, Verily, verily, I say unto thee.'].concat(Array(12).fill('Verse text.'), ['For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'])] },
]) + ';' + String.fromCharCode(10);

function startServer(root = PUBLIC) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    if (p === '/data/bible-kjv.js' && (process.env.HYMNFLOW_STUB_KJV === '1' || !fs.existsSync(path.join(root, p)))) {
      res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-store' });
      res.end(KJV_STUB);
      return;
    }
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(root, p);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
    resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => server.close(r)) });
  }));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launchBrowser({ lang = 'en-US' } = {}) {
  const exe = findBrowser();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'hymnflow-e2e-'));
  const proc = spawn(exe, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--lang=${lang}`,
    ...(process.env.CI ? ['--no-sandbox'] : []),   // GitHub runners restrict the Chrome sandbox
    'about:blank',
  ], { stdio: 'ignore', env: { ...process.env, LANGUAGE: lang } });   // Linux Chrome reads its language from LANGUAGE
  let port = 0;
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(150);
    if (fs.existsSync(portFile)) port = parseInt(fs.readFileSync(portFile, 'utf8').split('\n')[0], 10) || 0;
  }
  if (!port) { proc.kill(); throw new Error('browser did not start'); }

  const pages = [];
  async function newPage() {
    const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const waiting = new Map();
    const page = { errors: [], logs: [], violations: [], ws, targetId: t.id };
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); return; }
      if (msg.method === 'Runtime.exceptionThrown') page.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map(a => a.value ?? a.description ?? '').join(' ');
        (msg.params.type === 'error' ? page.errors : page.logs).push(text);
      }
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        const e = msg.params.entry;
        (/Content Security Policy|Refused to/i.test(e.text) ? page.violations : page.errors).push(e.text + (e.url ? ' @ ' + e.url : ''));
      }
    };
    const send = (method, params = {}) => new Promise(res => { const i = ++id; waiting.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
    // --lang alone does not reach navigator.language on every platform (not on Linux), so say it per page too
    const ua = (await send('Runtime.evaluate', { expression: 'navigator.userAgent', returnByValue: true })).result.result.value;
    await send('Emulation.setUserAgentOverride', { userAgent: ua, acceptLanguage: lang });

    page.send = send;   // raw DevTools call (screenshots, viewport)
    page.goto = async (url) => {
      const loaded = new Promise(res => { const prev = ws.onmessage; ws.onmessage = (m) => { prev(m); if (JSON.parse(m.data).method === 'Page.loadEventFired') { ws.onmessage = prev; res(); } }; });
      await send('Page.navigate', { url });
      await loaded;
    };
    page.eval = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
      return r.result.result.value;
    };
    page.waitFor = async (expression, timeout = 8000) => {
      const t0 = Date.now();
      for (;;) {
        let v; try { v = await page.eval(expression); } catch (e) { v = false; }
        if (v) return v;
        if (Date.now() - t0 > timeout) throw new Error('timed out waiting for: ' + expression);
        await sleep(100);
      }
    };
    page.sleep = sleep;
    page.close = async () => { try { ws.close(); } catch (e) { /* ignore */ } };
    pages.push(page);
    return page;
  }

  // Closes every open tab so each test starts with one clean page (background tabs can stall loads).
  async function closePages() {
    while (pages.length) {
      const p = pages.pop();
      await p.close();
      try { await fetch(`http://127.0.0.1:${port}/json/close/${p.targetId}`); } catch (e) { /* already gone */ }
    }
  }

  async function close() {
    for (const p of pages) await p.close();
    proc.kill();
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* locked on Windows: harmless temp dir */ }
  }
  return { newPage, closePages, close };
}

// Tiny test runner: sequential named tests, each gets a fresh storage state.
function createSuite(name) {
  const tests = [];
  return {
    test: (title, fn) => tests.push({ title, fn }),
    async run() {
      let failed = 0;
      for (const t of tests) {
        try {
          let timer;
          const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('test timed out after 45s')), 45000); });
          await Promise.race([t.fn(), limit]);
          clearTimeout(timer);
          console.log(`  ok   ${t.title}`);
        }
        catch (e) { failed++; console.error(`  FAIL ${t.title}\n       ${String(e.message).split('\n')[0]}`); }
      }
      console.log(`${name}: ${tests.length - failed}/${tests.length} passed`);
      return failed;
    },
  };
}

module.exports = { startServer, launchBrowser, findBrowser, requireBrowserOrSkip, createSuite, sleep };

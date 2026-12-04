/* HymnFlow stage view — read-only, large-text display for the worship team. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORE = 'hymnflow-stage';
  const t = (key, params) => (window.HymnFlowI18n ? window.HymnFlowI18n.getTranslation(key, params) : key);
  function load() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } }
  function save(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  const params = new URLSearchParams(location.search);
  const saved = load();
  const onWeb = /^https?:$/.test(location.protocol) && location.hostname;
  $('host').value = params.get('host') || saved.host || (onWeb ? location.hostname : '127.0.0.1');
  $('port').value = params.get('port') || saved.port || 4455;
  if (saved.password) $('password').value = saved.password;

  let state = null;
  let client = null;
  let status = 'disconnected';

  // ── fit the verse to the available space ──────────────────────────────────
  function fit() {
    const box = $('current');
    const area = $('stageMain');
    if (!box.textContent) return;
    const pad = getComputedStyle(area);
    const room = area.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    let lo = 18, hi = Math.max(lo, Math.min(room, 220));
    box.style.fontSize = hi + 'px';
    for (let i = 0; i < 12 && lo < hi; i++) {
      const mid = Math.ceil((lo + hi) / 2);
      box.style.fontSize = mid + 'px';
      if (box.scrollHeight <= room && box.scrollWidth <= box.clientWidth) lo = mid; else hi = mid - 1;
    }
    box.style.fontSize = lo + 'px';
  }

  // ── operator's message and timer ──────────────────────────────────────────
  let clockOffset = 0;      // dock computer's clock minus this device's

  const two = (n) => String(n).padStart(2, '0');
  function duration(seconds) {
    const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
    return h ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s);
  }

  function renderTimer() {
    const el = $('timer');
    const timer = state && state.stage && state.stage.timer;
    el.hidden = !timer;
    if (!timer) return;
    const now = Date.now() + clockOffset;
    // a countdown shows 0:01 during its last second, then counts the overrun as +0:00 upwards
    const left = timer.mode === 'down' ? (timer.at - now) / 1000 : null;
    const over = left !== null && left <= 0;
    el.classList.toggle('over', over);
    if (left === null) el.textContent = duration(Math.max(0, Math.floor((now - timer.at) / 1000)));
    else el.textContent = over ? '+' + duration(Math.floor(-left)) : duration(Math.ceil(left));
  }

  function renderExtras() {
    const note = (state && state.stage && state.stage.note) || '';
    $('note').textContent = note;
    $('note').hidden = !note;
    renderTimer();
  }
  setInterval(renderTimer, 250);

  // Scripture on its own layer while something else is on the main overlay.
  function renderLayer(layer) {
    $('layer').hidden = !layer;
    $('layerRef').textContent = layer ? [layer.reference, layer.translation].filter(Boolean).join(' · ') : '';
    $('layerText').textContent = layer ? layer.lines.join(' ') : '';
  }

  function render() {
    renderExtras();                 // first: the message changes the room left for the verse
    const cur = $('current');
    cur.textContent = '';
    cur.className = 'current';
    const hymn = state && state.hymn;
    const live = state && state.live;

    if (!state) {
      $('title').textContent = t(status === 'connected' ? 'stage.waiting' : 'remote.status.offline');
      $('meta').textContent = '';
      cur.className = 'current waiting';
      cur.textContent = status === 'connected' ? '' : t('stage.connectHint');
      $('next').textContent = ''; $('service').textContent = '';
      renderLayer(null);
      fit(); return;
    }

    if (live && live.kind !== 'hymn') {                       // scripture or a text slide is on screen
      $('title').textContent = live.reference || live.title || '';
      $('meta').textContent = live.translation || '';
      cur.classList.add('all-live');
      const span = document.createElement('span'); span.className = 'ln on'; span.textContent = live.lines.join('\n'); cur.appendChild(span);
    } else if (hymn) {
      $('title').textContent = hymn.title;
      $('meta').textContent = t('remote.verse', { n: hymn.verse, total: hymn.total }) + (hymn.chorus ? ' · ' + t('remote.chorus') : '');
      const lines = hymn.text.split('\n');
      const onScreen = new Set(live && live.kind === 'hymn' ? live.lines : []);
      const everything = !live;                               // nothing live: show the verse normally, no dimming
      if (everything) cur.classList.add('all-live');
      lines.forEach((ln, i) => {
        const span = document.createElement('span');
        span.className = 'ln' + (onScreen.has(ln) ? ' on' : '');
        span.textContent = ln + (i < lines.length - 1 ? '\n' : '');
        cur.appendChild(span);
      });
    } else {
      $('title').textContent = t('stage.waiting');
      $('meta').textContent = '';
    }

    renderLayer(state.layer);
    $('next').textContent = hymn && hymn.next && !(live && live.kind !== 'hymn') ? t('stage.next') + ':\n' + hymn.next : '';
    const sv = state.service;
    $('service').textContent = sv ? t('remote.serviceItem', { n: Math.max(sv.index + 1, 0), total: sv.total }) + (sv.next ? ' · ' + t('remote.nextItem', { label: sv.next }) : '') : '';
    fit();
  }

  function renderConn() {
    const key = { connected: 'remote.status.connected', connecting: 'remote.status.connecting', auth: 'remote.status.auth', error: 'remote.error.unreachable' }[status] || 'remote.status.offline';
    $('connStatus').textContent = t(key);
  }

  function connect() {
    const host = $('host').value.trim() || '127.0.0.1';
    const port = parseInt($('port').value, 10) || 4455;
    const password = $('password').value;
    save({ host, port, password });
    if (client) client.disconnect();
    client = window.HymnFlowWs.createClient({
      host, port, password,
      onStatus: (s) => { status = s; renderConn(); if (s === 'connected') $('settings').hidden = true; if (s === 'auth' || s === 'error') $('settings').hidden = false; render(); },
      onState: (s) => { state = s; if (Number.isFinite(s.now)) clockOffset = s.now - Date.now(); render(); },
    });
    client.connect();
  }

  $('btnConnect').addEventListener('click', connect);
  $('btnClose').addEventListener('click', () => { $('settings').hidden = true; });
  $('btnSettings').addEventListener('click', () => { $('settings').hidden = !$('settings').hidden; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('settings').hidden = true; if (e.key.toLowerCase() === 'f' && !/INPUT/.test(document.activeElement.tagName) && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); });
  window.addEventListener('resize', fit);
  window.addEventListener('languageChanged', () => { renderConn(); render(); });

  // clock + hide the cursor when idle
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => { const d = new Date(); $('clock').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  tick(); setInterval(tick, 15000);
  let idle; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 4000); };
  ['mousemove', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, wake, { passive: true })); wake();

  render();
  if (saved.host || params.get('host') || !onWeb) connect(); else $('settings').hidden = false;
})();

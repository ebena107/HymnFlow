/* HymnFlow phone remote — sends actions to the dock through OBS's websocket and shows what is live. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORE = 'hymnflow-remote';
  const t = (key, params) => (window.HymnFlowI18n ? window.HymnFlowI18n.getTranslation(key, params) : key);

  function load() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } }
  function save(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  const saved = load();
  const servedFromPc = /^https?:$/.test(location.protocol) && location.hostname;
  $('host').value = saved.host || (servedFromPc ? location.hostname : '');
  $('port').value = saved.port || 4455;
  if (saved.password) $('password').value = saved.password;
  $('remember').checked = saved.remember !== false;

  let lastState = null;
  let client = null;

  const STATUS = { connected: ['chip-on', 'remote.status.connected'], connecting: ['chip-wait', 'remote.status.connecting'],
    disconnected: ['chip-off', 'remote.status.offline'], error: ['chip-bad', 'remote.status.offline'], auth: ['chip-bad', 'remote.status.auth'] };
  let status = 'disconnected';

  function renderStatus() {
    const [cls, key] = STATUS[status] || STATUS.disconnected;
    const chip = $('statusChip');
    chip.className = 'chip ' + cls;
    chip.textContent = t(key);
    const on = status === 'connected';
    $('controlPanel').hidden = !on;
    $('connectPanel').hidden = on;
    const err = $('connectError');
    if (status === 'auth') { err.textContent = t('remote.error.auth'); err.hidden = false; }
    else if (status === 'error') { err.textContent = t('remote.error.unreachable'); err.hidden = false; }
    else err.hidden = true;
    $('btnConnect').disabled = status === 'connecting';
  }

  function renderState() {
    const st = lastState;
    const display = !!(st && st.display);
    const btn = $('btnDisplay');
    btn.classList.toggle('on', display);
    btn.setAttribute('aria-pressed', String(display));
    $('displayState').textContent = t(display ? 'remote.on' : 'remote.off');

    const hymn = st && st.hymn;
    const live = st && st.live;
    const title = live ? (live.reference || live.title) : (hymn ? hymn.title : '');
    $('nowTitle').textContent = title || t('remote.nothing');
    let meta = '';
    if (hymn && (!live || live.kind === 'hymn')) {
      meta = t('remote.verse', { n: hymn.verse, total: hymn.total }) + (hymn.chorus ? ' · ' + t('remote.chorus') : '');
    }
    if (live && live.translation) meta = live.translation;
    $('nowMeta').textContent = meta;
    const lines = $('nowLines');
    if (live) { lines.textContent = live.lines.join('\n'); lines.classList.remove('preview'); }
    else if (hymn) { lines.textContent = hymn.text; lines.classList.add('preview'); }
    else { lines.textContent = ''; lines.classList.remove('preview'); }
    $('nextLine').textContent = hymn && hymn.next ? t('remote.next') + ': ' + hymn.next.split('\n')[0] : '';
    const sv = st && st.service;
    $('serviceLine').textContent = sv ? t('remote.serviceItem', { n: Math.max(sv.index + 1, 0), total: sv.total }) + (sv.next ? ' · ' + t('remote.nextItem', { label: sv.next }) : '') : '';
    renderServiceList(sv);
    const pages = st && st.scripture && st.scripture.pages > 1 ? st.scripture : null;
    $('biblePages').hidden = !pages;
    $('biblePageInfo').textContent = pages ? t('remote.page', { page: pages.page, pages: pages.pages }) : '';
  }

  // ── pick any item in the service ──────────────────────────────────────────
  const ITEM_ICON = { hymn: '♪', scripture: '✝', announce: '📢', divider: '—' };
  let drawnList = '';

  function renderServiceList(sv) {
    const items = (sv && sv.items) || [];          // an older dock sends no list
    $('servicePanel').hidden = !items.length;
    const key = JSON.stringify([items, sv && sv.index]);
    if (key === drawnList) return;                  // keep the buttons (and focus) while nothing changed
    drawnList = key;
    const list = $('serviceList');
    list.textContent = '';
    items.forEach((item, index) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn item' + (index === sv.index ? ' on' : '');
      if (index === sv.index) b.setAttribute('aria-current', 'true');
      b.textContent = (ITEM_ICON[item.type] || '•') + ' ' + item.label;
      b.addEventListener('click', () => { if (client) client.send('goto_item', { index, label: item.label }); buzz(); });
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  // ── Bible look-up ─────────────────────────────────────────────────────────
  // The Bible lives in the dock; the phone asks it and shows the answer.
  const REPLY_TIMEOUT = 5000;
  let pending = null;       // { id, timer }
  let found = '';           // the reference "Show on screen" will send

  function bibleError(text) {
    $('bibleError').textContent = text;
    $('bibleError').hidden = !text;
  }

  function askDock(action, ref) {
    if (!client || !ref) { $('bibleRef').focus(); return; }
    if (pending) clearTimeout(pending.timer);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    pending = { id, timer: setTimeout(() => { pending = null; bibleError(t('remote.noReply')); }, REPLY_TIMEOUT) };
    bibleError('');
    client.send(action, { ref, requestId: id });
    buzz();
  }

  function onReply(reply) {
    if (!pending || reply.requestId !== pending.id) return;   // someone else's question
    clearTimeout(pending.timer);
    pending = null;
    found = reply.found ? reply.ref : '';
    $('btnShowVerse').disabled = !found;
    $('bibleResult').hidden = !reply.found;
    if (!reply.found) { bibleError(reply.error || ''); return; }
    $('bibleResultRef').textContent = reply.reference + (reply.translation ? ' (' + reply.translation + ')' : '');
    $('bibleResultText').textContent = reply.text;
  }

  $('bibleForm').addEventListener('submit', (e) => { e.preventDefault(); askDock('scripture_lookup', $('bibleRef').value.trim()); });
  $('btnShowVerse').addEventListener('click', () => askDock('scripture_show', found));
  // editing the reference means the preview no longer matches, so "show" must wait for a new look-up
  $('bibleRef').addEventListener('input', () => { found = ''; $('btnShowVerse').disabled = true; });

  // browsers refuse (and log an error) until the user has really touched the page
  function buzz() { if (navigator.vibrate && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) navigator.vibrate(12); }

  function connect() {
    const host = $('host').value.trim();
    const port = parseInt($('port').value, 10) || 4455;
    if (!host) { $('host').focus(); return; }
    const password = $('password').value;
    const remember = $('remember').checked;
    save(remember ? { host, port, password, remember } : { host, port, remember });
    if (client) client.disconnect();
    client = window.HymnFlowWs.createClient({
      host, port, password,
      onStatus: (s) => { status = s; renderStatus(); if (s === 'connected') keepAwake(); },
      onState: (s) => { lastState = s; renderState(); },
      onReply,
    });
    client.connect();
  }

  $('btnConnect').addEventListener('click', connect);
  $('btnDisconnect').addEventListener('click', () => { if (client) client.disconnect(); lastState = null; renderState(); });
  document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => {
    if (client) client.send(b.dataset.action);
    buzz();
  }));
  $('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });
  window.addEventListener('languageChanged', () => { renderStatus(); renderState(); });

  // keep the phone awake while controlling a service (not supported everywhere; harmless if absent)
  async function keepAwake() { try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { /* denied */ } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && status === 'connected') keepAwake(); });

  renderStatus();
  renderState();
  if (saved.host || servedFromPc) { if ($('host').value && (saved.host || saved.password)) connect(); }
})();

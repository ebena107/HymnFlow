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
  }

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
    });
    client.connect();
  }

  $('btnConnect').addEventListener('click', connect);
  $('btnDisconnect').addEventListener('click', () => { if (client) client.disconnect(); lastState = null; renderState(); });
  document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => {
    if (client) client.send(b.dataset.action);
    if (navigator.vibrate) navigator.vibrate(12);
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

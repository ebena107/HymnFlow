/* HymnFlow phone remote — sends actions to the dock through OBS's websocket and shows what is live. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORE = 'hymnflow-remote';
  const t = (key, params) => (window.HymnFlowI18n ? window.HymnFlowI18n.getTranslation(key, params) : key);

  function load() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } }
  function save(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  // Inside the Android app (see mobile/) a small native plugin is there; in a browser it is not.
  const cap = window.Capacitor;
  const native = (cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.HymnFlowNative) || null;

  const saved = load();
  // The app's own pages come from "localhost" too, and that is the phone, not the computer running OBS.
  const servedFromPc = !native && /^https?:$/.test(location.protocol) && location.hostname;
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
    const demo = !!(client && client.demo);
    chip.textContent = demo && status === 'connected' ? t('remote.demoStatus') : t(key);
    $('demoNote').hidden = !demo;
    const on = status === 'connected';
    if (native) native.setKeepAwake({ on }).catch(() => {});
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
    const layer = st && st.layer;         // scripture on its own layer, above what is shown here
    if (layer) meta = [meta, '✝ ' + layer.reference].filter(Boolean).join(' · ');
    $('nowMeta').textContent = meta;
    const lines = $('nowLines');
    if (live) { lines.textContent = live.lines.join('\n'); lines.classList.remove('preview'); }
    else if (hymn) { lines.textContent = hymn.text; lines.classList.add('preview'); }
    else { lines.textContent = ''; lines.classList.remove('preview'); }
    $('nextLine').textContent = hymn && hymn.next ? t('remote.next') + ': ' + hymn.next.split('\n')[0] : '';
    const sv = st && st.service;
    markCurrentService();
    $('serviceLine').textContent = sv ? t('remote.serviceItem', { n: Math.max(sv.index + 1, 0), total: sv.total }) + (sv.next ? ' · ' + t('remote.nextItem', { label: sv.next }) : '') : '';
    renderServiceList(sv);
    markCurrentSong();
    renderBibleSteps(bibleSteps(st));
    renderLayerButton(st && st.scLayer);
  }

  // Only a dock with the separate scripture overlay in use sends `scLayer`.
  function renderLayerButton(sc) {
    const btn = $('btnLayer');
    btn.hidden = !sc || !(sc.on || sc.ready);
    if (btn.hidden) return;
    btn.textContent = t(sc.on ? 'remote.hideScripture' : 'remote.showScripture') + (sc.reference ? ' · ' + sc.reference : '');
  }

  // ── stepping through the scripture on screen ──────────────────────────────
  // A newer dock steps verse by verse ("verses" in its state); an older one only turns pages.
  function renderBibleSteps(scripture) {
    const verses = !!(scripture && scripture.verses);
    const paged = !!(scripture && scripture.pages > 1);
    $('biblePages').hidden = !verses && !paged;
    $('btnBiblePrev').textContent = t(verses ? 'remote.btn.prevVerse' : 'remote.prevPage');
    $('btnBibleNext').textContent = t(verses ? 'remote.btn.nextVerse' : 'remote.nextPage');
    $('biblePageInfo').textContent = paged ? t('remote.page', { page: scripture.page, pages: scripture.pages }) : '';
  }

  // The Bible panel steps whichever layer the scripture is on.
  const bibleSteps = (st) => (st && (st.scripture || (st.layer && st.layer.step))) || null;
  // The big Verse buttons only follow scripture that has taken the hymn's place.
  const bibleVerses = () => !!(lastState && lastState.scripture && lastState.scripture.verses);

  function stepBible(step) {
    if (client) {
      const steps = bibleSteps(lastState);
      if (steps && steps.verses) client.send('scripture_verse', { step });
      else client.send(step > 0 ? 'scripture_next' : 'scripture_prev');
    }
    buzz();
  }

  // ── pick any item in the service ──────────────────────────────────────────
  const ITEM_ICON = { hymn: '♪', scripture: '✝', announce: '📢', divider: '—' };
  let drawnList = '';

  function renderServiceList(sv) {
    const items = (sv && sv.items) || [];          // an older dock sends no list
    $('serviceItems').hidden = !items.length;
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
    if (reply.type === 'songs') { onSongs(reply); return; }
    if (reply.type === 'services') { onServices(reply); return; }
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

  // ── saved services ────────────────────────────────────────────────────────
  let serviceAsk = null;    // { id, timer }

  function askServices() {
    if (serviceAsk) clearTimeout(serviceAsk.timer);
    serviceAsk = null;
    songMessage('serviceError', '');
    if (!client || !$('servicePanel').open) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    serviceAsk = { id, timer: setTimeout(() => { serviceAsk = null; songMessage('serviceError', t('remote.noReply')); }, REPLY_TIMEOUT) };
    client.send('service_list', { requestId: id });
  }

  function onServices(reply) {
    if (!serviceAsk || reply.requestId !== serviceAsk.id) return;
    clearTimeout(serviceAsk.timer);
    serviceAsk = null;
    const list = $('savedServices');
    list.textContent = '';
    reply.services.forEach((service) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn item';
      b.dataset.serviceId = service.id;
      b.textContent = service.name;
      const small = document.createElement('small');
      small.textContent = t('remote.itemCount', { count: service.count });
      b.appendChild(small);
      b.addEventListener('click', () => { if (client) client.send('service_select', { id: service.id }); buzz(); });
      li.appendChild(b);
      list.appendChild(li);
    });
    songMessage('serviceStatus', reply.services.length ? '' : t('remote.noServices'));
    markCurrentService();
  }

  function markCurrentService() {
    const current = lastState && lastState.service && lastState.service.id;
    $('savedServices').querySelectorAll('.item').forEach((b) => {
      const on = b.dataset.serviceId === current;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }

  // asked each time the drawer is opened, so a service saved a moment ago is there
  $('servicePanel').addEventListener('toggle', askServices);

  // ── song search ───────────────────────────────────────────────────────────
  let songAsk = null;       // { id, timer }
  let typing = 0;

  function songMessage(id, text) {
    $(id).textContent = text;
    $(id).hidden = !text;
  }

  function dropSongAsk() {
    if (songAsk) clearTimeout(songAsk.timer);
    songAsk = null;
  }

  function searchSongs() {
    clearTimeout(typing);
    dropSongAsk();
    const query = $('songQuery').value.trim();
    songMessage('songError', '');
    if (!query || !client) { $('songList').textContent = ''; songMessage('songStatus', ''); return; }
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    songAsk = { id, timer: setTimeout(() => { songAsk = null; songMessage('songError', t('remote.noReply')); }, REPLY_TIMEOUT) };
    client.send('hymn_search', { query, requestId: id });
  }

  function onSongs(reply) {
    if (!songAsk || reply.requestId !== songAsk.id) return;   // an older search, or another phone's
    dropSongAsk();
    const list = $('songList');
    list.textContent = '';
    reply.songs.forEach((song) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn item';
      b.dataset.songId = song.id;
      b.textContent = (song.ref ? song.ref + ' · ' : '') + song.title;
      if (song.author) {
        const small = document.createElement('small');
        small.textContent = song.author;
        b.appendChild(small);
      }
      b.addEventListener('click', () => { if (client) client.send('hymn_select', { id: song.id }); buzz(); });
      li.appendChild(b);
      list.appendChild(li);
    });
    let status = '';
    if (!reply.total) status = t('remote.noSongs');
    else if (reply.total > reply.songs.length) status = t('remote.moreSongs', { shown: reply.songs.length, total: reply.total });
    songMessage('songStatus', status);
    markCurrentSong();
  }

  function markCurrentSong() {
    const current = lastState && lastState.hymn && lastState.hymn.id;
    $('songList').querySelectorAll('.item').forEach((b) => {
      const on = b.dataset.songId === current;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }

  $('songQuery').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(searchSongs, 300); });
  $('songForm').addEventListener('submit', (e) => { e.preventDefault(); searchSongs(); $('songQuery').blur(); });

  $('bibleForm').addEventListener('submit', (e) => { e.preventDefault(); askDock('scripture_lookup', $('bibleRef').value.trim()); });
  $('btnShowVerse').addEventListener('click', () => askDock('scripture_show', found));
  // editing the reference means the preview no longer matches, so "show" must wait for a new look-up
  $('bibleRef').addEventListener('input', () => { found = ''; $('btnShowVerse').disabled = true; });

  // browsers refuse (and log an error) until the user has really touched the page
  function buzz() { if (navigator.vibrate && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) navigator.vibrate(12); }

  // In the app the password lives in the phone's encrypted storage, not in the web storage.
  function rememberLogin(host, port, password, remember) {
    const entry = { host, port, remember };
    if (native) native.setPassword({ value: remember ? password : '' }).catch(() => {});
    else if (remember) entry.password = password;
    save(entry);
  }

  // the same handlers serve OBS and the demo
  const handlers = {
    onStatus: (s) => {
      status = s;
      renderStatus();
      if (s === 'connected') { keepAwake(); askServices(); }
    },
    onState: (s) => { lastState = s; renderState(); },
    onReply,
  };

  // a new connection starts with empty lists: they may belong to another computer, or to the demo
  function clearLists() {
    ['songList', 'savedServices'].forEach((id) => { $(id).textContent = ''; });
    $('songQuery').value = '';
    $('bibleResult').hidden = true;
    $('btnShowVerse').disabled = true;
    found = '';
    lastState = null;
  }

  function startDemo() {
    if (client) client.disconnect();
    clearLists();
    client = window.HymnFlowDemo.createDemoClient(Object.assign({}, handlers));
    renderState();
    client.connect();
  }

  function connect() {
    const host = $('host').value.trim();
    const port = parseInt($('port').value, 10) || 4455;
    if (!host) { $('host').focus(); return; }
    const password = $('password').value;
    rememberLogin(host, port, password, $('remember').checked);
    if (client) client.disconnect();
    if (client && client.demo) clearLists();
    client = window.HymnFlowWs.createClient(Object.assign({ host, port, password }, handlers));
    client.connect();
  }

  $('btnConnect').addEventListener('click', connect);
  $('btnDisconnect').addEventListener('click', () => { if (client) client.disconnect(); lastState = null; renderState(); });
  document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => {
    const action = b.dataset.action;
    // while scripture is on screen, "Verse" means the next Bible verse, not the hymn waiting behind it
    if ((action === 'next_verse' || action === 'prev_verse') && bibleVerses()) { stepBible(action === 'next_verse' ? 1 : -1); return; }
    if (client) client.send(action);
    buzz();
  }));
  $('btnLayer').addEventListener('click', () => {
    const sc = lastState && lastState.scLayer;
    if (client && sc) client.send(sc.on ? 'layer_hide' : 'layer_show');
    buzz();
  });
  $('btnBiblePrev').addEventListener('click', () => stepBible(-1));
  $('btnBibleNext').addEventListener('click', () => stepBible(1));

  // ── scan OBS's "Show Connect Info" code (app only) ────────────────────────
  async function scanCode() {
    let result;
    try { result = await native.scanQr(); } catch (e) { songMessage('connectError', t('remote.scanFailed')); return; }
    if (!result || result.cancelled) return;
    const found = window.HymnFlowWs.parseConnectUri(result.value);
    if (!found) { songMessage('connectError', t('remote.scanInvalid')); return; }
    $('host').value = found.host;
    $('port').value = found.port;
    $('password').value = found.password;    // always replaced: an old password never goes to a new address
    connect();
  }
  if (native) {
    $('btnScan').hidden = false;
    $('btnScan').addEventListener('click', scanCode);
    $('btnDemo').hidden = false;
    $('btnDemo').addEventListener('click', startDemo);
  }
  $('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });
  window.addEventListener('languageChanged', () => { renderStatus(); renderState(); });

  // keep the phone awake while controlling a service (not supported everywhere; harmless if absent)
  // (the app does this natively, so that Disconnect lets the screen sleep again)
  async function keepAwake() { try { if (!native && navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { /* denied */ } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && status === 'connected') keepAwake(); });

  renderStatus();
  renderState();

  async function start() {
    let password = saved.password || '';
    if (native) {
      try {
        if (password) {   // saved by the first app build: move it out of web storage
          await native.setPassword({ value: password });
          const kept = Object.assign({}, saved);
          delete kept.password;
          save(kept);
        } else password = (await native.getPassword()).value || '';
      } catch (e) { /* it has to be typed again */ }
      if (password && !$('password').value) $('password').value = password;
    }
    if (client) return;   // the user was quicker
    if ((saved.host || servedFromPc) && $('host').value && (saved.host || password)) connect();
  }
  start();
})();

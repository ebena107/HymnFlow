/**
 * Demo mode for the Android app: a stand-in for OBS and the dock, so the remote can be tried
 * (also by an app store reviewer) without either. It has the same connect / send / disconnect
 * shape as the client in hfws.js, opens no connection and stores nothing.
 */
(function (root) {
  'use strict';

  // Invented sample songs, and Psalm 117 from the King James Version (public domain).
  const SONGS = [
    { id: 'demo-1', ref: 'DEMO 1', title: 'Sample Morning Song', author: 'HymnFlow demo',
      verses: ['Sample verse one, first line\nSample verse one, second line\nSample verse one, third line\nSample verse one, fourth line',
        'Sample verse two, first line\nSample verse two, second line'],
      chorus: 'Sample chorus, first line\nSample chorus, second line' },
    { id: 'demo-2', ref: 'DEMO 2', title: 'Sample Evening Song', author: 'HymnFlow demo',
      verses: ['Another first line\nAnother second line', 'A closing first line\nA closing second line'], chorus: '' },
  ];
  const PSALM = ['O praise the LORD, all ye nations: praise him, all ye people.',
    'For his merciful kindness is great toward us: and the truth of the LORD endureth for ever. Praise ye the LORD.'];
  const SERVICES = [
    { id: 'demo-sunday', name: 'Sample Sunday service', items: [
      { type: 'hymn', label: 'Sample Morning Song', song: 'demo-1' }, { type: 'announce', label: 'Welcome', text: 'Welcome to the sample service' },
      { type: 'scripture', label: 'Psalm 117' }, { type: 'hymn', label: 'Sample Evening Song', song: 'demo-2' }] },
    { id: 'demo-midweek', name: 'Sample midweek meeting', items: [
      { type: 'announce', label: 'Notices', text: 'Sample notice' }, { type: 'hymn', label: 'Sample Evening Song', song: 'demo-2' }] },
  ];
  const LINES = 2;

  // "Psalm 117", "ps 117:2", "Psalm 117 1-2" → [first, last] verse numbers, or null
  function parsePsalm(ref) {
    const m = /^\s*ps(?:alms?|a)?\.?\s*117(?:\s*[: ]\s*([12])(?:\s*[- ]\s*([12]))?)?\s*$/i.exec(String(ref));
    if (!m) return null;
    const first = Number(m[1] || 1);
    const last = Number(m[2] || m[1] || 2);
    return last < first ? null : [first, last];
  }
  const psalmRef = ([a, b]) => 'Psalm 117:' + (a === b ? a : a + '-' + b);

  function createDemoClient(opts) {
    const o = opts || {};
    let on = false;
    let song = SONGS[0];
    let verse = 0;
    let offset = 0;
    let chorus = false;
    let display = false;
    let live = null;        // { kind: 'hymn' } | { kind: 'text', lines, title } | { kind: 'scripture', range, page }
    let before = null;      // what Restore brings back
    let service = null;
    let item = -1;

    const text = () => (chorus ? song.chorus : song.verses[verse]);
    const pick = (next) => { song = next; verse = 0; offset = 0; chorus = false; if (display) live = { kind: 'hymn' }; };
    const darken = () => { if (live) before = { live, display }; live = null; display = false; };

    function state() {
      let shown = null;
      if (live && live.kind === 'hymn') {
        shown = { kind: 'hymn', title: song.title, reference: '', lines: text().split('\n').slice(offset, offset + LINES) };
      } else if (live && live.kind === 'text') {
        shown = { kind: 'text', title: live.title, reference: '', lines: live.lines };
      } else if (live) {
        const n = live.range[0] + live.page;
        shown = { kind: 'scripture', title: '', reference: psalmRef(live.range), translation: 'KJV', lines: [PSALM[n - 1]] };
      }
      const scripture = live && live.kind === 'scripture' ? { page: live.page + 1, pages: live.range[1] - live.range[0] + 1, verses: true } : null;
      return {
        source: 'hymnflow-state', display, live: shown, scripture,
        hymn: { id: song.id, title: song.title, author: song.author, verse: verse + 1, total: song.verses.length, chorus,
          text: text(), next: !chorus && verse + 1 < song.verses.length ? song.verses[verse + 1] : '' },
        service: service && { id: service.id, name: service.name, items: service.items.map((i) => ({ type: i.type, label: i.label })),
          index: item, total: service.items.length, next: item + 1 < service.items.length ? service.items[item + 1].label : '' },
      };
    }

    const later = (fn) => setTimeout(() => { if (on) fn(); }, 0);
    const publish = () => later(() => { if (o.onState) o.onState(state()); });
    const reply = (type, requestId, data) => later(() => { if (o.onReply) o.onReply(Object.assign({ source: 'hymnflow-reply', type, requestId }, data)); });

    function showScripture(range) { live = { kind: 'scripture', range, page: 0 }; display = true; }

    function goto(index) {
      const entry = service && service.items[index];
      if (!entry) return;
      item = index;
      if (entry.type === 'hymn') { if (live && live.kind !== 'hymn') live = null; pick(SONGS.find((s) => s.id === entry.song)); }
      else if (entry.type === 'announce') { live = { kind: 'text', title: entry.label, lines: [entry.text] }; display = true; }
      else if (entry.type === 'scripture') showScripture([1, 2]);
    }

    function stepVerse(step) {
      if (chorus) { chorus = false; offset = 0; if (step > 0 && verse + 1 < song.verses.length) verse++; }
      else if (step > 0 && song.chorus) { chorus = true; offset = 0; }
      else if (song.verses[verse + step]) { verse += step; offset = 0; }
      if (display) live = { kind: 'hymn' };
    }

    function scriptureStep(step) {
      if (!live || live.kind !== 'scripture') return;
      const n = live.range[0] + live.page + step;
      if (n >= live.range[0] && n <= live.range[1]) live = Object.assign({}, live, { page: live.page + step });
      else if (PSALM[n - 1]) showScripture([n, n]);
    }

    const actions = {
      sync() {},
      next_verse() { stepVerse(1); },
      prev_verse() { stepVerse(-1); },
      next_line() { if (offset + LINES < text().split('\n').length) offset += LINES; if (display) live = { kind: 'hymn' }; },
      prev_line() { offset = Math.max(0, offset - LINES); if (display) live = { kind: 'hymn' }; },
      next_item() { goto(item + 1); },
      prev_item() { goto(item - 1); },
      toggle_display() { if (display) darken(); else { display = true; live = { kind: 'hymn' }; } },
      blank() { darken(); },
      clear() { darken(); },
      restore() { if (before) { ({ live, display } = before); before = null; } },
      jump_chorus() { if (song.chorus) { chorus = true; offset = 0; if (display) live = { kind: 'hymn' }; } },
      goto_item(d) { goto(d.index); },
      scripture_verse(d) { scriptureStep(d.step === -1 ? -1 : 1); },
      hymn_select(d) { const found = SONGS.find((s) => s.id === d.id); if (found) pick(found); },
      hymn_search(d) {
        const q = String(d.query || '').toLowerCase();
        const songs = SONGS.filter((s) => (s.ref + ' ' + s.title + ' ' + s.author).toLowerCase().includes(q))
          .map(({ id, ref, title, author }) => ({ id, ref, title, author }));
        reply('songs', d.requestId, { total: songs.length, songs });
      },
      service_list(d) { reply('services', d.requestId, { services: SERVICES.map((s) => ({ id: s.id, name: s.name, count: s.items.length })) }); },
      service_select(d) {
        const found = SERVICES.find((s) => s.id === d.id);
        if (found && found !== service) { service = found; item = -1; }
      },
      scripture_lookup(d) { answer(d, false); },
      scripture_show(d) { answer(d, true); },
    };

    function answer(d, show) {
      const range = parsePsalm(d.ref);
      if (!range) { reply('scripture', d.requestId, { found: false, ref: d.ref, error: o.noScripture || 'The demo has only Psalm 117.' }); return; }
      if (show) showScripture(range);
      reply('scripture', d.requestId, { found: true, ref: d.ref, reference: psalmRef(range), translation: 'KJV',
        text: PSALM.slice(range[0] - 1, range[1]).join('\n\n') });
    }

    return {
      demo: true,
      connect() { on = true; later(() => { if (o.onStatus) o.onStatus('connected'); if (o.onState) o.onState(state()); }); },
      disconnect() { if (!on) return; on = false; if (o.onStatus) o.onStatus('disconnected'); },
      send(action, data) {
        if (on && Object.prototype.hasOwnProperty.call(actions, action)) { actions[action](data || {}); publish(); }
        return Promise.resolve();
      },
    };
  }

  const api = { createDemoClient };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HymnFlowDemo = api;
})(typeof window !== 'undefined' ? window : globalThis);

// The app's demo mode answers like the dock does, for every action the remote can send.
const assert = require('node:assert');
const { createDemoClient } = require('../public/remote/demo.js');
const { ACTIONS } = require('../public/remote/hfws.js');

// longer than the coarsest timer tick (about 16 ms on Windows): replies arrive on a second timer
const settle = () => new Promise((r) => setTimeout(r, 40));

(async () => {
  const statuses = [];
  let state = null;
  const replies = [];
  const demo = createDemoClient({ onStatus: (s) => statuses.push(s), onState: (s) => { state = s; }, onReply: (r) => replies.push(r) });
  const send = async (action, data) => { demo.send(action, data); await settle(); };

  demo.send('toggle_display');           // nothing happens before connecting
  await settle();
  assert.equal(state, null);

  demo.connect();
  await settle();
  assert.deepEqual(statuses, ['connected']);
  assert.equal(state.display, false);
  assert.equal(state.live, null);

  await send('toggle_display');
  assert.equal(state.live.kind, 'hymn');
  assert.equal(state.live.lines.length, 2);
  await send('next_line');
  assert.match(state.live.lines[0], /third line/);
  await send('next_verse');
  assert.equal(state.hymn.chorus, true);
  await send('next_verse');
  assert.equal(state.hymn.verse, 2);
  await send('blank');
  assert.equal(state.live, null);
  await send('restore');
  assert.equal(state.live.kind, 'hymn');

  await send('hymn_search', { query: 'evening', requestId: 'a' });
  assert.deepEqual(replies.pop().songs.map((s) => s.id), ['demo-2']);
  await send('hymn_select', { id: 'demo-2' });
  assert.equal(state.hymn.title, 'Sample Evening Song');

  await send('service_list', { requestId: 'b' });
  assert.equal(replies.pop().services.length, 2);
  const screen = JSON.stringify(state.live);
  await send('service_select', { id: 'demo-sunday' });
  assert.equal(state.service.total, 4);
  assert.equal(JSON.stringify(state.live), screen, 'loading a service shows nothing');
  await send('goto_item', { index: 1 });
  assert.equal(state.live.kind, 'text');
  await send('next_item');
  assert.equal(state.live.reference, 'Psalm 117:1-2');
  assert.equal(state.scripture.pages, 2);

  await send('scripture_lookup', { ref: 'John 3:16', requestId: 'c' });
  assert.equal(replies.pop().found, false);
  await send('scripture_show', { ref: 'ps 117:1', requestId: 'd' });
  assert.equal(replies.pop().found, true);
  assert.equal(state.live.reference, 'Psalm 117:1');
  await send('scripture_verse', { step: 1 });
  assert.equal(state.live.reference, 'Psalm 117:2');
  await send('scripture_verse', { step: 1 });
  assert.equal(state.live.reference, 'Psalm 117:2', 'the end stays put');

  // every action is handled or harmlessly ignored
  for (const action of [...ACTIONS, 'nonsense', 'toString', '__proto__']) await send(action, { requestId: 'z' });

  demo.disconnect();
  assert.equal(statuses.at(-1), 'disconnected');
  console.log('demo tests passed');
})().catch((e) => { console.error(e); process.exit(1); });

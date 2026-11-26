// A minimal fake OBS (obs-websocket v5) server for tests. It implements only what HymnFlow uses:
// the password handshake, CustomEvent broadcast, and the scene / input / scene-item requests and
// events behind "hotkeys without Python". Everything it receives is recorded in `requests`.
const crypto = require('node:crypto');
const http = require('node:http');

const sha256b64 = (s) => crypto.createHash('sha256').update(s).digest('base64');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(text) {
  const data = Buffer.from(text);
  const n = data.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255])
    : Buffer.concat([Buffer.from([0x81, 127]), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; })()]);
  return Buffer.concat([head, data]);
}

function startMockObs({ password = '' } = {}) {
  const clients = new Set();
  const requests = [];
  const scenes = new Map();   // sceneName -> [{ sceneItemId, sourceName, sceneItemEnabled }]
  let nextItemId = 1;

  const server = http.createServer((req, res) => { res.writeHead(426); res.end('Upgrade Required'); });

  function send(c, obj) { if (!c.socket.destroyed) c.socket.write(frame(JSON.stringify(obj))); }
  function emit(eventType, eventData, intent) {
    for (const c of clients) if (c.identified && (c.subs & intent)) send(c, { op: 5, d: { eventType, eventIntent: intent, eventData } });
  }
  const ok = (c, r, data) => send(c, { op: 7, d: { requestType: r.requestType, requestId: r.requestId, requestStatus: { result: true, code: 100 }, responseData: data || {} } });
  const fail = (c, r, code, comment) => send(c, { op: 7, d: { requestType: r.requestType, requestId: r.requestId, requestStatus: { result: false, code, comment } } });

  function handle(c, msg) {
    if (msg.op === 1) {                                           // Identify
      if (password) {
        const secret = sha256b64(password + c.salt);
        if (msg.d.authentication !== sha256b64(secret + c.challenge)) { c.socket.write(Buffer.from([0x88, 2, 0x0f, 0xa9])); c.socket.end(); return; }
      }
      c.identified = true; c.subs = msg.d.eventSubscriptions ?? 33;
      send(c, { op: 2, d: { negotiatedRpcVersion: 1 } });
      return;
    }
    if (msg.op !== 6 || !c.identified) return;
    const r = msg.d;
    const d = r.requestData || {};
    requests.push({ type: r.requestType, data: d });
    switch (r.requestType) {
      case 'BroadcastCustomEvent': emit('CustomEvent', d.eventData, 1); ok(c, r); break;
      case 'CreateScene':
        if (scenes.has(d.sceneName)) return fail(c, r, 601, 'already exists');
        scenes.set(d.sceneName, []); ok(c, r); break;
      case 'CreateInput': {
        const items = scenes.get(d.sceneName);
        if (!items) return fail(c, r, 600, 'no such scene');
        if ([...scenes.values()].flat().some(i => i.sourceName === d.inputName)) return fail(c, r, 601, 'already exists');
        const item = { sceneItemId: nextItemId++, sourceName: d.inputName, sceneItemEnabled: d.sceneItemEnabled !== false };
        items.push(item); ok(c, r, { sceneItemId: item.sceneItemId }); break;
      }
      case 'GetSceneItemList': {
        const items = scenes.get(d.sceneName);
        if (!items) return fail(c, r, 600, 'no such scene');
        ok(c, r, { sceneItems: items.map(i => ({ ...i })) }); break;
      }
      case 'SetSceneItemEnabled': {
        const item = (scenes.get(d.sceneName) || []).find(i => i.sceneItemId === d.sceneItemId);
        if (!item) return fail(c, r, 600, 'no such item');
        const changed = item.sceneItemEnabled !== d.sceneItemEnabled;
        item.sceneItemEnabled = d.sceneItemEnabled; ok(c, r);
        if (changed) emit('SceneItemEnableStateChanged', { sceneName: d.sceneName, sceneItemId: item.sceneItemId, sceneItemEnabled: item.sceneItemEnabled }, 128);
        break;
      }
      case 'RemoveInput':
        for (const items of scenes.values()) { const i = items.findIndex(x => x.sourceName === d.inputName); if (i >= 0) items.splice(i, 1); }
        ok(c, r); break;
      case 'RemoveScene': scenes.delete(d.sceneName); ok(c, r); break;
      default: fail(c, r, 204, 'unknown request');
    }
  }

  server.on('upgrade', (req, socket) => {
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const c = { socket, identified: false, subs: 0, salt: crypto.randomBytes(16).toString('base64'), challenge: crypto.randomBytes(16).toString('base64') };
    clients.add(c);
    send(c, { op: 0, d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1, ...(password ? { authentication: { challenge: c.challenge, salt: c.salt } } : {}) } });
    let buf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        if (buf.length < 2) return;
        const opcode = buf[0] & 0x0f;
        let len = buf[1] & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        const masked = (buf[1] & 0x80) !== 0;
        if (buf.length < off + (masked ? 4 : 0) + len) return;
        const mask = masked ? buf.subarray(off, off + 4) : null;
        if (masked) off += 4;
        const payload = Buffer.from(buf.subarray(off, off + len));
        if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
        buf = buf.subarray(off + len);
        if (opcode === 8) { socket.end(); return; }
        if (opcode === 9) { socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload])); continue; }
        if (opcode === 1) { try { handle(c, JSON.parse(payload.toString('utf8'))); } catch (e) { /* ignore malformed */ } }
      }
    });
    socket.on('close', () => clients.delete(c));
    socket.on('error', () => clients.delete(c));
  });

  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({
    port: server.address().port,
    requests,
    scenes,
    clients,
    // Simulate pressing the OBS hotkey bound to "Show '<inputName>'": the item becomes enabled.
    pressHotkey(inputName) {
      for (const [sceneName, items] of scenes) {
        const item = items.find(i => i.sourceName === inputName);
        if (item) { item.sceneItemEnabled = true; emit('SceneItemEnableStateChanged', { sceneName, sceneItemId: item.sceneItemId, sceneItemEnabled: true }, 128); return true; }
      }
      return false;
    },
    // Broadcast a custom event exactly as the Python script (or a phone) would.
    broadcast(eventData) { emit('CustomEvent', eventData, 1); },
    close: () => new Promise(r => { for (const c of clients) c.socket.destroy(); server.close(r); }),
  })));
}

module.exports = { startMockObs };

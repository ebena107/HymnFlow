/**
 * HymnFlow websocket client — shared by the phone remote and the stage view.
 *
 * Talks to OBS's built-in obs-websocket (v5) server:
 *   - sends HymnFlow actions as custom events (the dock listens for them)
 *   - receives the dock's state broadcasts ({source:'hymnflow-state', ...})
 *     and its answers to look-ups ({source:'hymnflow-reply', ...})
 *
 * Phones load the page over plain http, where the browser's crypto.subtle (SHA-256) is
 * unavailable, so a small pure-JS SHA-256 is included as a fallback for the password handshake.
 */
(function (root) {
  'use strict';

  const ACTIONS = ['next_verse', 'prev_verse', 'next_line', 'prev_line', 'next_item', 'prev_item',
    'toggle_display', 'blank', 'clear', 'jump_chorus', 'restore', 'sync',
    // these carry data: goto_item {index, label}, scripture_lookup / scripture_show {ref, requestId},
    // hymn_search {query, requestId}, hymn_select {id}, service_list {requestId}, service_select {id},
    // scripture_verse {step: 1 | -1}
    'hymn_search', 'hymn_select', 'service_list', 'service_select', 'scripture_verse',
    'goto_item', 'scripture_lookup', 'scripture_show', 'scripture_next', 'scripture_prev'];

  // ── SHA-256 (FIPS 180-4) ────────────────────────────────────────────────
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function sha256(bytes) {
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    const len = bytes.length;
    const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
    padded.set(bytes);
    padded[len] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padded.length - 8, Math.floor((len * 8) / 0x100000000), false);
    dv.setUint32(padded.length - 4, (len * 8) >>> 0, false);
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const w = new Uint32Array(64);
    for (let off = 0; off < padded.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    const out = new Uint8Array(32);
    const odv = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) odv.setUint32(i * 4, h[i], false);
    return out;
  }

  function utf8(str) { return new TextEncoder().encode(str); }
  function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }

  // base64(SHA-256(str)) — browser crypto when available (secure contexts), pure JS otherwise
  async function sha256b64(str) {
    const bytes = utf8(str);
    if (root.crypto && root.crypto.subtle) {
      try { return b64(new Uint8Array(await root.crypto.subtle.digest('SHA-256', bytes))); } catch (e) { /* fall back */ }
    }
    return b64(sha256(bytes));
  }

  // ── OBS's "Show Connect Info" QR code ───────────────────────────────────
  // obsws://<address>:<port>/<password>, without "/<password>" when authentication is off.
  // The password is not escaped, so it is everything after the first "/" that follows the port.
  function parseConnectUri(text) {
    const m = /^obsws:\/\/(\[[0-9a-fA-F:.]+\]|[^\s:/?#@[\]]+):(\d{1,5})(?:\/([\s\S]*))?$/.exec(String(text || '').trim());
    if (!m) return null;
    const port = Number(m[2]);
    if (port < 1 || port > 65535) return null;
    return { host: m[1], port, password: m[3] || '' };
  }

  // ── obs-websocket v5 client ─────────────────────────────────────────────
  function createClient(opts) {
    const o = Object.assign({ host: '127.0.0.1', port: 4455, password: '', subscriptions: 1, reconnect: true }, opts);
    let ws = null;
    let timer = null;
    let wanted = false;
    let retry = 0;
    let reqId = 0;
    const pending = new Map();
    const client = { status: 'disconnected' };

    function setStatus(s, detail) { client.status = s; if (o.onStatus) o.onStatus(s, detail); }

    function sendRaw(obj) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(obj)); return true; } return false; }

    client.request = (requestType, requestData) => new Promise((resolve, reject) => {
      const requestId = 'hf-' + (++reqId);
      pending.set(requestId, { resolve, reject });
      if (!sendRaw({ op: 6, d: { requestType, requestId, requestData: requestData || {} } })) {
        pending.delete(requestId); reject(new Error('not connected'));
      }
      setTimeout(() => { if (pending.has(requestId)) { pending.delete(requestId); reject(new Error('timeout')); } }, 8000);
    });

    client.send = (action, data) => client.request('BroadcastCustomEvent', { eventData: Object.assign({}, data, { source: 'hymnflow', action }) }).catch(() => {});

    function open() {
      clearTimeout(timer);
      setStatus('connecting');
      try { ws = new WebSocket(`ws://${o.host}:${o.port}`); } catch (e) { setStatus('error', String(e)); schedule(); return; }
      const sock = ws;
      sock.onmessage = async (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch (_) { return; }
        if (msg.op === 0) {                                   // Hello
          const a = msg.d.authentication;
          const identify = { op: 1, d: { rpcVersion: 1, eventSubscriptions: o.subscriptions } };
          if (a) {
            if (!o.password) { setStatus('auth', 'password required'); return; }
            const secret = await sha256b64(o.password + a.salt);
            identify.d.authentication = await sha256b64(secret + a.challenge);
          }
          sendRaw(identify);
        } else if (msg.op === 2) {                            // Identified
          retry = 0; setStatus('connected');
          client.send('sync');                                // ask the dock for its current state
        } else if (msg.op === 5) {                            // Event
          const d = msg.d || {};
          if (d.eventType === 'CustomEvent' && d.eventData && d.eventData.source === 'hymnflow-state') {
            if (o.onState) o.onState(d.eventData);
          } else if (d.eventType === 'CustomEvent' && d.eventData && d.eventData.source === 'hymnflow-reply') {
            if (o.onReply) o.onReply(d.eventData);
          } else if (o.onEvent) o.onEvent(d.eventType, d.eventData);
        } else if (msg.op === 7) {                            // RequestResponse
          const p = pending.get(msg.d.requestId);
          if (p) { pending.delete(msg.d.requestId); p.resolve(msg.d); }
        }
      };
      sock.onerror = () => setStatus('error');
      sock.onclose = (ev) => {
        ws = null;
        // 4009 = authentication failed
        if (ev && ev.code === 4009) { setStatus('auth', 'wrong password'); wanted = false; return; }
        if (client.status !== 'auth') setStatus('disconnected');
        if (wanted) schedule();
      };
    }

    function schedule() {
      if (!o.reconnect || !wanted) return;
      retry++;
      timer = setTimeout(open, Math.min(8000, 1000 * retry));
    }

    client.connect = () => { wanted = true; if (ws) { try { ws.onclose = null; ws.close(); } catch (e) { /* ignore */ } ws = null; } open(); };
    client.disconnect = () => { wanted = false; clearTimeout(timer); if (ws) { try { ws.onclose = null; ws.close(); } catch (e) { /* ignore */ } ws = null; } setStatus('disconnected'); };
    client.configure = (next) => Object.assign(o, next);
    return client;
  }

  const api = { ACTIONS, sha256, sha256b64, createClient, parseConnectUri };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HymnFlowWs = api;
})(typeof window !== 'undefined' ? window : globalThis);

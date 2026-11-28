// The pure-JS SHA-256 (used by phones on plain http) must match the platform's, and the
// obs-websocket password handshake must produce the exact value OBS expects.
const assert = require('node:assert');
const crypto = require('node:crypto');
const { sha256, sha256b64, parseConnectUri } = require('../public/remote/hfws.js');

// OBS's "Show Connect Info" QR code: the password is not escaped
assert.deepEqual(parseConnectUri('obsws://192.168.1.20:4455/abc123'), { host: '192.168.1.20', port: 4455, password: 'abc123' });
assert.deepEqual(parseConnectUri(' obsws://10.0.0.5:4455 '), { host: '10.0.0.5', port: 4455, password: '' });
assert.deepEqual(parseConnectUri('obsws://studio-pc:5000/a/b:c@d?e#f %2F'), { host: 'studio-pc', port: 5000, password: 'a/b:c@d?e#f %2F' });
assert.deepEqual(parseConnectUri('obsws://[fe80::1]:4455/x'), { host: '[fe80::1]', port: 4455, password: 'x' });
for (const bad of ['', null, 'http://192.168.1.20:4455/x', 'obsws://192.168.1.20/x', 'obsws://:4455/x', 'obsws://a@evil:4455/x',
  'obsws://host:0/x', 'obsws://host:70000/x', 'obsws://ho st:4455/x', 'obsws://host:4455x']) {
  assert.equal(parseConnectUri(bad), null, `accepted ${bad}`);
}

const hex = (u8) => Buffer.from(u8).toString('hex');
const ref = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// NIST vectors
assert.equal(hex(sha256(new TextEncoder().encode(''))), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
assert.equal(hex(sha256(new TextEncoder().encode('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

// many lengths around the 55/56/64-byte padding boundaries, plus Unicode
for (const s of ['', 'a', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(63), 'x'.repeat(64), 'x'.repeat(65), 'x'.repeat(1000),
  'Gloryland ọ̀rọ̀ 賛美 ✝', 'pässwörd' + 'y'.repeat(120)]) {
  assert.equal(hex(sha256(new TextEncoder().encode(s))), ref(s), `mismatch for length ${s.length}`);
}
for (let i = 0; i < 200; i++) {
  const s = crypto.randomBytes(1 + (i * 7) % 300).toString('base64');
  assert.equal(hex(sha256(new TextEncoder().encode(s))), ref(s));
}

// obs-websocket v5 authentication: secret = b64(sha256(password + salt)); auth = b64(sha256(secret + challenge))
(async () => {
  const password = 'supersecretpassword', salt = 'lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=', challenge = 'ZNTAeVXHc0J3ZCBAJ1+VLgxQ4fhM1SOkQn4fAgdwoYM=';
  const b64 = (buf) => buf.toString('base64');
  const secret = b64(crypto.createHash('sha256').update(password + salt).digest());
  const expected = b64(crypto.createHash('sha256').update(secret + challenge).digest());
  const got = await sha256b64(await sha256b64(password + salt) + challenge);
  assert.equal(got, expected);
  console.log('hfws tests passed');
})();

// The pure-JS SHA-256 (used by phones on plain http) must match the platform's, and the
// obs-websocket password handshake must produce the exact value OBS expects.
const assert = require('node:assert');
const crypto = require('node:crypto');
const { sha256, sha256b64 } = require('../public/remote/hfws.js');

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

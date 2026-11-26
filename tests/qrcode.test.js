// The QR code printed by start-remote. The expected matrix below was checked with an independent
// decoder (OpenCV), so any change to the encoder that alters a module fails here.
const assert = require('node:assert');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '..', 'scripts', 'qrcode.ps1');
const shell = ['pwsh', 'powershell'].find(s => !spawnSync(s, ['-NoProfile', '-Command', 'exit 0']).error);
if (!shell) { console.log('qrcode tests skipped (no PowerShell found)'); process.exit(0); }

function matrix(text) {
  const cmd = `. '${script.replace(/'/g, "''")}'; $m = New-QrMatrix '${text}'; if ($m) { $m | ForEach-Object { ($_ | ForEach-Object { [int]$_ }) -join '' } }`;
  const r = spawnSync(shell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.split(/\s+/).filter(Boolean);
}

const rows = matrix('http://192.168.100.200:8765/remote/');
assert.equal(rows.length, 29, 'a 35-character address needs a version 3 code');
assert.equal(crypto.createHash('sha256').update(rows.join('\n')).digest('hex'), '10abe69ab8d24648a846cd9c6218d87753e1e3f26d2ec1cf25a6e66ba29dbab4');
assert.deepEqual(matrix('x'.repeat(107)), [], 'text too long for the supported sizes is refused, not truncated');
console.log('qrcode tests passed');

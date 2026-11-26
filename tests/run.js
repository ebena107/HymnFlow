// Minimal test runner: runs every tests/*.test.js in a child process.
const { readdirSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
let failed = 0;
// unit tests first, then the browser end-to-end tests (they skip themselves if no browser is installed)
const dirs = [__dirname, path.join(__dirname, 'e2e')];
for (const dir of dirs) {
  for (const f of readdirSync(dir).filter(n => n.endsWith('.test.js')).sort()) {
    const r = spawnSync(process.execPath, [path.join(dir, f)], { stdio: 'inherit' });
    if (r.status !== 0) { failed++; console.error(`FAIL ${path.relative(__dirname, path.join(dir, f))}`); }
  }
}
if (failed) { console.error(`${failed} test file(s) failed`); process.exit(1); }
console.log('all test files passed');

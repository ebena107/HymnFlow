// Builds mobile/www from the web sources in ../public. www/ is generated: never edit it.
// public/remote and public/i18n stay the only source; files are copied byte for byte.
'use strict';

const fs = require('fs');
const path = require('path');

const mobile = path.resolve(__dirname, '..');
const source = path.resolve(mobile, '..', 'public');
const www = path.join(mobile, 'www');

// The same relative layout as public/, so "../i18n/..." in remote/index.html keeps working.
const FOLDERS = [
  { name: 'remote', include: () => true },
  { name: 'i18n', include: (file) => file.endsWith('.js') },
];

fs.rmSync(www, { recursive: true, force: true });

for (const { name, include } of FOLDERS) {
  fs.cpSync(path.join(source, name), path.join(www, name), {
    recursive: true,
    filter: (src) => fs.statSync(src).isDirectory() || include(src),
  });
}

// Capacitor needs an index.html at the root of webDir. No script, so no CSP exception is needed.
fs.writeFileSync(path.join(www, 'index.html'),
  '<!doctype html>\n<meta charset="utf-8">\n' +
  '<meta http-equiv="refresh" content="0; url=remote/index.html">\n' +
  '<title>HymnFlow Remote</title>\n');

// Fail the build if the remote starts loading a file this script does not copy.
const page = path.join(www, 'remote', 'index.html');
const refs = [...fs.readFileSync(page, 'utf8').matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
const missing = refs.filter((ref) => !fs.existsSync(path.resolve(path.dirname(page), ref)));
if (missing.length) {
  console.error('remote/index.html refers to files that were not copied: ' + missing.join(', '));
  process.exit(1);
}

console.log(`Copied ${FOLDERS.map((f) => 'public/' + f.name).join(' and ')} to mobile/www (${refs.length} references checked).`);

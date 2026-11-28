// Draws the app icon, splash screens and store graphics from the shapes below: node scripts/make-icons.js
// The PNGs and XML it writes are committed; run it only after changing the design.
// It renders with the installed Chrome or Edge, using the browser harness of the repo's tests.
'use strict';

const fs = require('fs');
const path = require('path');
const H = require('../../tests/e2e/harness');

const res = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'res');

const BLUE = '#1d6fd6';      // --primary of the remote
const DARK = '#121212';      // --bg of the remote
const WHITE = '#ffffff';
const LIGHT = '#a9ceff';

// On Android's 108 x 108 icon canvas; everything stays inside the central circle that no mask cuts off.
const SHAPES = [
  // note head, stem and flag
  { fill: WHITE, d: 'M34.7 60.4 C32.9 55.6 36.5 51.2 42.8 49.9 C49.1 48.6 53.4 49.6 54.6 53.6 C55.8 57.8 52.2 62.5 45.9 63.9 C40.2 65.1 36 63.9 34.7 60.4 Z' },
  { fill: WHITE, d: 'M50.4 27 H55 V56 H50.4 Z' },
  { fill: WHITE, d: 'M55 27 C57 36 73 37.5 70.5 52 C67.5 43.5 61 42.5 55 42 Z' },
  // two lines of lyrics: the lower third
  { fill: WHITE, d: 'M35.5 68 H72.5 A2.75 2.75 0 0 1 72.5 73.5 H35.5 A2.75 2.75 0 0 1 35.5 68 Z' },
  { fill: LIGHT, d: 'M42 77 H66 A2 2 0 0 1 66 81 H42 A2 2 0 0 1 42 77 Z' },
];

const vector = (shapes) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by scripts/make-icons.js -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
${shapes.map((s) => `    <path android:fillColor="${s.fill}" android:pathData="${s.d}" />`).join('\n')}
</vector>
`;

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`;

// Runs in the browser. kind: 'square' | 'round' (icons before Android 8) or 'splash'.
function draw(kind, width, height, shapes, blue, dark) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  const paint = (cx, cy, scale) => {     // scale: pixels per unit of the 108 canvas
    g.save();
    g.translate(cx - 54 * scale, cy - 54 * scale);
    g.scale(scale, scale);
    for (const s of shapes) { g.fillStyle = s.fill; g.fill(new Path2D(s.d)); }
    g.restore();
  };
  const tile = (x, y, size, radius) => { g.fillStyle = blue; g.beginPath(); g.roundRect(x, y, size, size, radius); g.fill(); };
  if (kind === 'splash') {
    g.fillStyle = dark;
    g.fillRect(0, 0, width, height);
    const size = Math.round(Math.min(width, height) * 0.34);
    tile((width - size) / 2, (height - size) / 2, size, size * 0.22);
    paint(width / 2, height / 2, size / 72);
  } else {
    const size = width * 0.9;           // a small margin, as launcher icons of that time had
    tile((width - size) / 2, (width - size) / 2, size, kind === 'round' ? size / 2 : size * 0.18);
    paint(width / 2, width / 2, size / 72);
  }
  return canvas.toDataURL('image/png').split(',')[1];
}

// Google Play's graphics: a full square 512 px icon (the store rounds it) and the 1024 x 500 banner.
// The banner is a JPEG because the store refuses transparency there.
function drawStore(kind, shapes, blue, dark) {
  const canvas = document.createElement('canvas');
  const icon = kind === 'icon';
  canvas.width = icon ? 512 : 1024;
  canvas.height = icon ? 512 : 500;
  const g = canvas.getContext('2d');
  const paint = (cx, cy, scale) => {
    g.save();
    g.translate(cx - 54 * scale, cy - 54 * scale);
    g.scale(scale, scale);
    for (const s of shapes) { g.fillStyle = s.fill; g.fill(new Path2D(s.d)); }
    g.restore();
  };
  g.fillStyle = icon ? blue : dark;
  g.fillRect(0, 0, canvas.width, canvas.height);
  if (icon) paint(256, 256, 512 / 72);
  else {
    g.fillStyle = blue; g.beginPath(); g.roundRect(90, 120, 260, 260, 58); g.fill();
    paint(220, 250, 260 / 72);
    g.fillStyle = '#ffffff'; g.font = 'bold 68px Arial, sans-serif'; g.fillText('HymnFlow', 410, 222);
    g.fillText('Remote', 410, 300);
    g.fillStyle = '#b8b8b8'; g.font = '30px Arial, sans-serif'; g.fillText('Control hymns in OBS from your phone', 412, 358);
  }
  return canvas.toDataURL(icon ? 'image/png' : 'image/jpeg', 0.95).split(',')[1];
}

(async () => {
  H.requireBrowserOrSkip();
  const browser = await H.launchBrowser();
  try {
    const page = await browser.newPage();
    const png = async (file, kind, width, height) => {
      const data = await page.eval(`(${draw})(${[kind, width, height, SHAPES, BLUE, DARK].map((v) => JSON.stringify(v)).join(',')})`);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    };

    const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
    for (const [density, size] of Object.entries(densities)) {
      const dir = path.join(res, 'mipmap-' + density);
      await png(path.join(dir, 'ic_launcher.png'), 'square', size, size);
      await png(path.join(dir, 'ic_launcher_round.png'), 'round', size, size);
      fs.rmSync(path.join(dir, 'ic_launcher_foreground.png'), { force: true });   // the vector replaces it
    }

    // every splash.png keeps the size it already has (width and height are in the PNG header)
    for (const dir of fs.readdirSync(res).filter((d) => d.startsWith('drawable'))) {
      const file = path.join(res, dir, 'splash.png');
      if (!fs.existsSync(file)) continue;
      const header = fs.readFileSync(file);
      await png(file, 'splash', header.readUInt32BE(16), header.readUInt32BE(20));
    }

    const store = path.resolve(__dirname, '..', 'store', 'graphics');
    fs.mkdirSync(store, { recursive: true });
    for (const [kind, file] of [['icon', 'store-icon-512.png'], ['banner', 'feature-graphic-1024x500.jpg']]) {
      const data = await page.eval(`(${drawStore})(${[kind, SHAPES, BLUE, DARK].map((v) => JSON.stringify(v)).join(',')})`);
      fs.writeFileSync(path.join(store, file), Buffer.from(data, 'base64'));
    }

    fs.writeFileSync(path.join(res, 'drawable-v24', 'ic_launcher_foreground.xml'), vector(SHAPES));
    for (const name of ['ic_launcher.xml', 'ic_launcher_round.xml']) fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', name), adaptive);
    fs.writeFileSync(path.join(res, 'values', 'ic_launcher_background.xml'),
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BLUE}</color>\n    <color name="splash_background">${DARK}</color>\n</resources>\n`);
    console.log('icon and splash screens written to', res);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });

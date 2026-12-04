// Runs the Android project's Gradle wrapper on any OS: node scripts/gradle.js assembleDebug
'use strict';

const path = require('path');
const { spawnSync } = require('child_process');

const android = path.resolve(__dirname, '..', 'android');
const windows = process.platform === 'win32';
const args = process.argv.slice(2);

const result = windows
  ? spawnSync('cmd.exe', ['/c', path.join(android, 'gradlew.bat'), ...args], { cwd: android, stdio: 'inherit' })
  : spawnSync('./gradlew', args, { cwd: android, stdio: 'inherit' });

if (result.error) console.error(result.error.message);
process.exit(result.status === null ? 1 : result.status);

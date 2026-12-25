// Packs the built website, its server and the APK into release/BuyThis-website.zip:  npm run apk && npm run package
// Whoever downloads it only needs Node.js: no npm install, no build.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const release = path.join(root, 'release'), dir = path.join(release, 'BuyThis'), zip = path.join(release, 'BuyThis-website.zip');
for (const f of ['dist/index.html', 'release/BuyThis.apk']) if (!fs.existsSync(path.join(root, f))) { console.error(`${f} is missing. Run  npm run apk  first.`); process.exit(1); }

fs.rmSync(dir, { recursive: true, force: true });
fs.rmSync(zip, { force: true });
for (const f of ['dist', 'server', 'Start BuyThis.bat', 'Start with Windows.bat', 'release/BuyThis.apk']) fs.cpSync(path.join(root, f), path.join(dir, f), { recursive: true });
fs.writeFileSync(path.join(dir, 'README.txt'), [
  'BuyThis, by ZannaFella', '',
  '1. Install Node.js 22 or newer: https://nodejs.org',
  '2. Windows: double-click "Start BuyThis.bat". Anything else: node server/server.mjs',
  '3. Open the address it shows. Phones on the same Wi-Fi can use the "On your phone" one,',
  '   and add /BuyThis.apk to it to get the Android app.', '',
  'To keep it to this computer only: node server/server.mjs --local',
  'Your plans stay in each browser. Settings has a backup to move them.', '',
  'Source: https://github.com/zannafella/BuyThis', '',
].join('\r\n'));
// Windows' own tar can write zips; so can the bsdtar on a Mac.
const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:/Windows', 'System32/tar.exe') : 'bsdtar';
execFileSync(tar, ['-a', '-c', '-f', zip, '-C', release, 'BuyThis'], { stdio: 'inherit' });
fs.rmSync(dir, { recursive: true, force: true });
console.log(`release/BuyThis-website.zip  ${(fs.statSync(zip).size / 1e6).toFixed(1)} MB`);

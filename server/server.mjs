// Serves the built website (dist/) to this PC and to phones on the same network. No dependencies.
//   node server/server.mjs [--port 8080] [--local] [--background]
// --local: only this PC can open it.
// --background: no window. What it would have printed goes to buythis-server.log in the temp folder.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const apk = path.join(root, 'release', 'BuyThis.apk');
const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1]) || Number(process.env.PORT) || 8080;
const local = args.includes('--local');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive',
};

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('The website has not been built yet. Run:  npm install  then  npm run build');
  process.exit(1);
}

if (args.includes('--background')) {
  const log = fs.openSync(path.join(os.tmpdir(), 'buythis-server.log'), 'w');
  // "--hidden" does nothing itself: it is how server/startup.ps1 recognises this copy when turning it off.
  spawn(process.execPath, [process.argv[1], ...args.filter((a) => a !== '--background'), '--hidden'], { cwd: root, detached: true, windowsHide: true, stdio: ['ignore', log, log] }).unref();
  process.exit(0);
}

/** Addresses other devices on the same network can use, the likeliest first. Looked up each time: Wi-Fi can change. */
function addresses() {
  if (local) return [];
  // Real network cards first: VPN and virtual machine adapters rarely lead anywhere useful.
  const virtual = /vethernet|virtual|vmware|vbox|hyper-v|wsl|tailscale|zerotier|docker|mumu/i;
  // 0a:00:27 is VirtualBox's host-only network, which phones can't reach.
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.') && !a.mac.startsWith('0a:00:27')).map((a) => ({ name, url: `http://${a.address}:${port}` })))
    .sort((a, b) => virtual.test(a.name) - virtual.test(b.name));
}

/** The only files that can ever be served: what is in dist, plus the APK. */
function resolve(url) {
  let p;
  try { p = decodeURIComponent(new URL(url, 'http://x').pathname); } catch { return null; }
  if (p === '/BuyThis.apk') return apk;
  const file = path.join(dist, p === '/' ? 'index.html' : p);
  return file.startsWith(dist + path.sep) && !p.includes('\0') ? file : null;
}

const server = http.createServer((req, res) => {
  const fail = (code, text) => { res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(req.method === 'HEAD' ? undefined : text); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Method not allowed');
  // For the "On your phone" card in Settings.
  if (req.url === '/phone.json') {
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    return res.end(req.method === 'HEAD' ? undefined : JSON.stringify(addresses().map((a) => a.url)));
  }
  const file = resolve(req.url);
  if (!file) return fail(404, 'Not found');
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return fail(404, 'Not found');
    const ext = path.extname(file);
    const headers = {
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'Content-Length': stat.size,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      // Built files have a hash in their name, everything else must be fresh after an update.
      'Cache-Control': file.startsWith(path.join(dist, 'assets')) ? 'public, max-age=31536000, immutable' : 'no-cache',
    };
    if (ext === '.apk') headers['Content-Disposition'] = 'attachment; filename="BuyThis.apk"';
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. BuyThis may already be running, or try:  node server/server.mjs --port 8081` : e.message);
  process.exit(1);
});
server.listen(port, local ? '127.0.0.1' : '0.0.0.0', () => {
  console.log(`\n  BuyThis is running.\n\n  On this PC:      http://localhost:${port}`);
  if (!local) {
    for (const a of addresses()) console.log(`  On your phone:   ${a.url}   (${a.name})`);
    if (fs.existsSync(apk)) console.log(`\n  Android app:     add /BuyThis.apk to the phone address`);
    console.log('\n  "localhost" only works on this PC. Phones need the other address and the same Wi-Fi. If Windows asks, allow access.');
  }
  if (!args.includes('--hidden')) console.log('  Close this window to stop.\n');
});

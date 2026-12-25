// Draws the app icons from tools/art/icon.svg with headless Chrome: node tools/make-icons.mjs
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const svg = fs.readFileSync(path.join(root, 'tools/art/icon.svg'), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'buythis-icons-'));

const jobs = [];
const draw = (out, size, look = {}) => jobs.push([out, size, look]);

async function render([out, size, { scale = 1, radius = 0, background = true }], n) {
  const art = background ? svg : svg.replace(/<rect[^>]*>/, '');
  const inner = size * scale, off = (size - inner) / 2;
  const html = path.join(tmp, `${n}.html`), shot = path.join(tmp, `${n}.png`);
  fs.writeFileSync(html, `<style>html,body{margin:0;background:transparent;overflow:hidden}div{position:absolute;left:${off}px;top:${off}px;width:${inner}px;height:${inner}px;border-radius:${radius * 100}%;overflow:hidden}svg{display:block}</style><div>${art}</div>`);
  await promisify(execFile)(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000', `--user-data-dir=${path.join(tmp, `p${n}`)}`, `--window-size=${size},${size}`, `--screenshot=${shot}`, 'file:///' + html.replace(/\\/g, '/')]);
  fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
  fs.copyFileSync(shot, path.join(root, out));
}

draw('public/icon-512.png', 512);
draw('public/icon-192.png', 192, { radius: 0.2 });
const res = 'android/app/src/main/res';
if (fs.existsSync(path.join(root, res))) {
  for (const [d, n] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    draw(`${res}/mipmap-${d}/ic_launcher.png`, 48 * n, { radius: 0.2 });
    draw(`${res}/mipmap-${d}/ic_launcher_round.png`, 48 * n, { radius: 0.5 });
    draw(`${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * n, { background: false, scale: 0.9 });
  }
}
// Four at a time: each one starts its own Chrome.
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) { const n = next++; await render(jobs[n], n); } }));
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

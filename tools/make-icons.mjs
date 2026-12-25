// Draws the app icons and the README logo from src/art/mark.svg with headless Chrome: node tools/make-icons.mjs
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const mark = fs.readFileSync(path.join(root, 'src/art/mark.svg'), 'utf8');
// 71% wide keeps the whole mark inside the circle that round and maskable icons are cut to.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#C2410C"/>${mark.replace('<svg ', '<svg x="74" y="152" width="364" height="208.7" color="#fff" ')}</svg>`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'buythis-icons-'));

const jobs = [];
const draw = (out, size, look = {}) => jobs.push([out, size, look]);

async function render([out, size, { scale = 1, radius = 0, background = true, height = size, html: page }], n) {
  const art = background ? svg : svg.replace(/<rect[^>]*>/, '');
  const inner = size * scale, off = (size - inner) / 2;
  const html = path.join(tmp, `${n}.html`), shot = path.join(tmp, `${n}.png`);
  fs.writeFileSync(html, page ?? `<style>html,body{margin:0;background:transparent;overflow:hidden}div{position:absolute;left:${off}px;top:${off}px;width:${inner}px;height:${inner}px;border-radius:${radius * 100}%;overflow:hidden}svg{display:block}</style><div>${art}</div>`);
  await promisify(execFile)(chrome, ['--headless=new', '--allow-file-access-from-files', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000', `--user-data-dir=${path.join(tmp, `p${n}`)}`, `--window-size=${size},${height}`, `--screenshot=${shot}`, 'file:///' + html.replace(/\\/g, '/')]);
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
    draw(`${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * n, { background: false, scale: 0.79 });
  }
}
// The README logo, once for light pages and once for dark ones.
const font = pathToFileURL(path.join(root, 'node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2'));
for (const [name, color] of [['light', '#1B1A17'], ['dark', '#F3F0E8']]) {
  jobs.push([`docs/logo-${name}.png`, 640, { height: 520, html: `<style>@font-face{font-family:M;src:url('${font}');font-weight:100 900}body{margin:0;overflow:hidden;color:${color};text-align:center}h1{font:800 132px/1.2 M;letter-spacing:-5px;margin:0 0 18px}i{font-style:normal;font-weight:330;margin-right:11px}svg{width:500px}</style><h1><i>Buy</i>This</h1>${mark}` }]);
}
// Four at a time: each one starts its own Chrome.
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) { const n = next++; await render(jobs[n], n); } }));
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

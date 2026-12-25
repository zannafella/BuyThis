import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';

const port = 18480;
const get = (path: string, method = 'GET') => new Promise<{ status: number; type: string; body: string }>((ok, no) => {
  // http.request sends the path as is; fetch would tidy away the "..".
  http.request({ host: '127.0.0.1', port, path, method }, (res) => {
    let body = '';
    res.on('data', (d) => (body += d)).on('end', () => ok({ status: res.statusCode!, type: String(res.headers['content-type']), body }));
  }).on('error', no).end();
});

test('the server serves the site and nothing outside it', { skip: !fs.existsSync('dist/index.html') && 'run npm run build first' }, async () => {
  const p = spawn(process.execPath, ['server/server.mjs', '--local', '--port', String(port)]);
  try {
    await new Promise((ok, no) => { p.stdout.once('data', ok); p.stderr.once('data', (d) => no(new Error(String(d)))); });
    const home = await get('/');
    assert.equal(home.status, 200);
    assert.match(home.type, /text\/html/);
    const js = /src="\.\/(assets\/[^"]+\.js)"/.exec(home.body)![1];
    assert.match((await get('/' + js)).type, /javascript/);
    assert.equal((await get('/?from=phone')).status, 200);
    for (const bad of ['/../package.json', '/..%2fpackage.json', '/..%5cpackage.json', '/%2e%2e/package.json', '/assets/../../package.json', '/C:/Windows/win.ini', '/%00', '/%', '/assets', '/nope']) {
      assert.equal((await get(bad)).status, 404, bad);
    }
    assert.equal((await get('/', 'POST')).status, 405);
    assert.equal((await get('/phone.json')).body, '[]', '--local has no phone address');
  } finally { p.kill(); }
});

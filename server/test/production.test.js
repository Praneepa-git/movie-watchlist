import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import * as fs from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

test('production serves the SPA and API safely with isolated storage and build files', { timeout: 30000 }, async (t) => {
  const serverDirectory = fileURLToPath(new URL('..', import.meta.url));
  const directory = await fs.mkdtemp(join(serverDirectory, '.production-test-'));
  const source = join(directory, 'server', 'src');
  const dist = join(directory, 'client', 'dist');
  const data = join(directory, 'server', 'data', 'movies.json');
  let server;
  let child;
  t.after(async () => {
    await stopChild();
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    assert.equal(dirname(directory), serverDirectory.replace(/[\\/]$/, ''));
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  });
  await fs.cp(join(serverDirectory, 'src'), source, { recursive: true });
  await fs.mkdir(join(dist, 'assets'), { recursive: true });
  await fs.mkdir(dirname(data), { recursive: true });
  await fs.writeFile(data, '[]\n');
  const html = '<!doctype html><html><body>Isolated production build</body></html>';
  await fs.writeFile(join(dist, 'index.html'), html);
  await fs.writeFile(join(dist, 'assets', 'app.js'), 'console.log("fixture");');
  await fs.writeFile(join(dist, 'assets', 'app.css'), 'body{color:white}');
  const { createApp } = await import(pathToFileURL(join(source, 'app.js')));
  server = createApp({ production: true }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const get = (path, options = {}) => fetch(origin + path, { signal: AbortSignal.timeout(3000), ...options });

  async function stopChild() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }

  await t.test('direct page routes and refreshes serve HTML, including HEAD requests', async () => {
    for (const path of ['/', '/movies', '/watchlist', '/watched', '/favorites', '/statistics', '/movies/new', '/movies/fixture', '/movies/fixture/edit', '/unknown-page']) {
      const response = await get(path, { headers: { Accept: 'text/html' } });
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get('content-type'), /text\/html/);
      assert.equal(await response.text(), html);
    }
    assert.equal((await get('/statistics', { method: 'HEAD' })).status, 200);
  });

  await t.test('API routes and unknown API paths retain their JSON contracts', async () => {
    assert.deepEqual(await (await get('/api/movies')).json(), []);
    assert.equal((await (await get('/api/statistics')).json()).totalMovies, 0);
    for (const path of ['/api', '/api/missing', '/api/movies/missing', '/API/missing']) {
      const response = await get(path, { headers: { Accept: 'text/html' } });
      assert.equal(response.status, 404);
      const body = await response.json();
      assert.equal(body.success, false);
      assert.match(body.message, /not found/);
    }
  });

  await t.test('static assets use the correct MIME types; missing files never receive the SPA', async () => {
    for (const [path, type] of [['/assets/app.js', /javascript/], ['/assets/app.css', /text\/css/]]) {
      const response = await get(path);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), type);
    }
    for (const path of ['/assets/missing.js', '/assets/missing', '/assets', '/favicon.ico', '/missing.png']) {
      const response = await get(path, { headers: { Accept: 'text/html' } });
      assert.equal(response.status, 404, path);
      assert.equal((await response.json()).success, false);
    }
    assert.equal((await get('/movies', { headers: { Accept: 'application/json' } })).status, 404);
    assert.equal((await get('/movies', { method: 'POST' })).status, 404);
  });

  await t.test('source, local records, configuration and traversal paths are not exposed', async () => {
    for (const path of ['/server/data/movies.json', '/data/movies.json', '/server/src/server.js', '/src/app.js', '/package.json', '/.env', '/.git/config', '/%2e%2e%2fserver/data/movies.json']) {
      assert.equal((await get(path)).status, 404, path);
    }
    assert.equal(await fs.readFile(data, 'utf8'), '[]\n');
  });

  await t.test('missing build produces a useful startup error', () => {
    assert.throws(() => createApp({ production: true, clientDirectory: join(directory, 'missing') }), /npm --prefix client run build/);
  });

  await t.test('portable production entry starts from another directory and records persist across process restart', async (processTest) => {
    processTest.after(stopChild);
    const reservation = createServer();
    reservation.listen(0, '127.0.0.1');
    await once(reservation, 'listening');
    const port = reservation.address().port;
    await new Promise(resolve => reservation.close(resolve));
    const childOrigin = `http://127.0.0.1:${port}`;
    async function startChild() {
      child = spawn(process.execPath, [join(source, 'production.js')], {
        cwd: directory, env: { ...process.env, NODE_ENV: 'development', PORT: String(port) }, windowsHide: true,
      });
      let output = '';
      child.stdout.on('data', chunk => { output += chunk; });
      child.stderr.on('data', chunk => { output += chunk; });
      for (let attempt = 0; attempt < 100; attempt += 1) {
        if (output.includes('is listening')) return;
        if (child.exitCode !== null) throw new Error(output);
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      throw new Error(`Production startup timed out: ${output}`);
    }
    await startChild();
    assert.equal(await (await fetch(childOrigin + '/statistics')).text(), html);
    const created = await fetch(childOrigin + '/api/movies', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Persisted fixture', releaseYear: 2000, genre: 'Drama' }),
    });
    assert.equal(created.status, 201);
    const movie = await created.json();
    await stopChild();
    await startChild();
    assert.deepEqual(await (await fetch(childOrigin + `/api/movies/${movie.id}`)).json(), movie);
    await stopChild();
  });

  await t.test('production entry exits unsuccessfully and explains how to build when index.html is absent', async () => {
    await fs.rename(join(dist, 'index.html'), join(dist, 'index.saved'));
    child = spawn(process.execPath, [join(source, 'production.js')], { cwd: directory, env: { ...process.env, PORT: '0' }, windowsHide: true });
    let output = '';
    child.stderr.on('data', chunk => { output += chunk; });
    const [code] = await once(child, 'exit');
    assert.equal(code, 1);
    assert.match(output, /Production frontend build is missing or unreadable/);
    assert.match(output, /npm --prefix client run build/);
  });
});

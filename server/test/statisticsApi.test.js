import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import * as fs from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { calculateStatistics } from '../src/utils/movieStatistics.js';

test('statistics endpoint is read-only, filter independent and uses the existing storage error contract', async (t) => {
  const serverDirectory = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
  const directory = await fs.mkdtemp(join(serverDirectory, '.statistics-test-'));
  let server;
  t.after(async () => {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    assert.equal(dirname(directory), serverDirectory);
    await fs.rm(directory, { recursive: true, force: true });
  });
  await fs.cp(join(serverDirectory, 'src'), join(directory, 'src'), { recursive: true });
  const dataPath = join(directory, 'data', 'movies.json');
  await fs.mkdir(dirname(dataPath));
  const movies = [
    { id: 'a', title: 'Alpha', genre: 'Drama', status: 'WATCHED', rating: 8.5, duration: 90, watchedDate: new Date().toISOString(), addedDate: '2026-01-01' },
    { id: 'b', title: 'Beta', genre: 'DRAMA', status: 'PLANNED', rating: null, isFavorite: true },
  ];
  const fixture = JSON.stringify(movies, null, 3);
  await fs.writeFile(dataPath, fixture);
  const { default: app } = await import(pathToFileURL(join(directory, 'src', 'app.js')));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const get = path => fetch(baseUrl + path, { signal: AbortSignal.timeout(3000) });

  await t.test('success returns one complete snapshot regardless of supplied search and filters', async () => {
    const expected = calculateStatistics(movies);
    for (const suffix of ['', '?search=missing&status=PLANNED&genre=Action']) {
      const response = await get(`/api/statistics${suffix}`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /application\/json/);
      assert.deepEqual(await response.json(), expected);
    }
    assert.equal(await fs.readFile(dataPath, 'utf8'), fixture);
  });
  await t.test('movie mutations are reflected by the next statistics snapshot', async () => {
    const response = await fetch(`${baseUrl}/api/movies/b`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'WATCHED', rating: 9.25, duration: 30 }),
    });
    assert.equal(response.status, 200);
    const stats = await (await get('/api/statistics')).json();
    assert.equal(stats.watchedMovies, 2);
    assert.equal(stats.averageRating, 8.875);
    assert.equal(stats.totalWatchedDuration, 120);
  });
  await t.test('empty storage returns zero-safe statistics', async () => {
    await fs.writeFile(dataPath, '[]');
    assert.deepEqual(await (await get('/api/statistics')).json(), calculateStatistics([]));
    assert.equal(await fs.readFile(dataPath, 'utf8'), '[]');
  });
  await t.test('corrupted, non-array and unreadable storage return JSON 500 without altering data', async () => {
    for (const contents of ['{broken', '{}']) {
      await fs.writeFile(dataPath, contents);
      const response = await get('/api/statistics');
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), { success: false, message: 'Internal server error' });
      assert.equal(await fs.readFile(dataPath, 'utf8'), contents);
    }
    await fs.unlink(dataPath);
    await fs.mkdir(dataPath);
    assert.equal((await get('/api/statistics')).status, 500);
    assert.ok((await fs.stat(dataPath)).isDirectory());
  });
});

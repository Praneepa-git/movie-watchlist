import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import * as fs from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

test('existing HTTP responses stay intact using an isolated copy of the backend', async (t) => {
  const serverDirectory = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
  let server;
  // Keep dependency resolution under server/node_modules while isolating the data path.
  const directory = await fs.mkdtemp(join(serverDirectory, '.api-test-'));
  // Register cleanup before any preparation that can fail, including reading live data.
  t.after(async () => {
    if (server?.listening) {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }

    assert.equal(dirname(directory), serverDirectory);
    await fs.rm(directory, { recursive: true, force: true });
  });

  const realDataPath = join(serverDirectory, 'data', 'movies.json');
  const realDataBefore = await fs.readFile(realDataPath);

  await fs.cp(join(serverDirectory, 'src'), join(directory, 'src'), { recursive: true });
  const { default: app } = await import(pathToFileURL(join(directory, 'src', 'app.js')));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  for (const [path, status, body] of [
    ['/api/health', 200, { success: true, message: 'Movie Watchlist API is running' }],
    ['/api/movies', 200, []],
    ['/api/unknown', 404, { success: false, message: 'Endpoint not found' }],
  ]) {
    const response = await fetch(baseUrl + path, { signal: AbortSignal.timeout(3000) });
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), body);
  }

  const isolatedDataPath = join(directory, 'data', 'movies.json');
  assert.deepEqual(JSON.parse(await fs.readFile(isolatedDataPath, 'utf8')), []);
  const fixtureMovies = [{ title: 'Interstellar' }];
  await fs.writeFile(isolatedDataPath, JSON.stringify(fixtureMovies));
  const response = await fetch(`${baseUrl}/api/movies`, { signal: AbortSignal.timeout(3000) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), fixtureMovies);
  assert.deepEqual(JSON.parse(await fs.readFile(isolatedDataPath, 'utf8')), fixtureMovies);
  assert.deepEqual(await fs.readFile(realDataPath), realDataBefore);
});

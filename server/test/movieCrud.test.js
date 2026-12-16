import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import * as fs from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const validInput = { title: 'Interstellar', releaseYear: 2014, genre: 'Science fiction' };

async function createApiFixture(t) {
  const serverDirectory = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
  let server;
  let baseUrl;
  // Copy source beneath server so Express resolves normally but storage uses fixture data.
  const directory = await fs.mkdtemp(join(serverDirectory, '.crud-test-'));
  t.after(async () => {
    try {
      await stop();
    } finally {
      assert.equal(dirname(directory), serverDirectory);
      await fs.rm(directory, { recursive: true, force: true });
    }
  });

  await fs.cp(join(serverDirectory, 'src'), join(directory, 'src'), { recursive: true });
  const dataPath = join(directory, 'data', 'movies.json');
  await fs.mkdir(dirname(dataPath));
  await fs.writeFile(dataPath, '[]\n');
  const { default: app } = await import(pathToFileURL(join(directory, 'src', 'app.js')));

  async function start() {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }

  async function stop() {
    if (server?.listening) {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }

  async function request(method, path, input) {
    const options = { method, signal: AbortSignal.timeout(3000) };

    if (input !== undefined) {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(input);
    }

    const response = await fetch(baseUrl + path, options);
    assert.match(response.headers.get('content-type'), /application\/json/);
    return { response, body: await response.json() };
  }

  await start();
  return {
    request, start, stop, dataPath,
    get baseUrl() { return baseUrl; },
    async savedMovies() { return JSON.parse(await fs.readFile(dataPath, 'utf8')); },
  };
}

function expectJson(result, status, expected) {
  assert.equal(result.response.status, status, JSON.stringify(result.body));

  if (expected !== undefined) {
    assert.deepEqual(result.body, expected);
  }

  return result.body;
}

const notFound = { success: false, message: 'Movie not found' };
const deleted = { success: true, message: 'Movie deleted successfully' };

test('POST creates and persists the complete movie model with server-generated fields', async (t) => {
  const api = await createApiFixture(t);
  const before = Date.now();
  const result = await api.request('POST', '/api/movies', { ...validInput, title: '  Interstellar  ' });
  const movie = expectJson(result, 201);
  assert.deepEqual(movie, {
    ...validInput,
    id: movie.id,
    addedDate: movie.addedDate,
    duration: null,
    director: '',
    posterUrl: '',
    description: '',
    status: 'PLANNED',
    rating: null,
    review: '',
    isFavorite: false,
    watchedDate: null,
  });
  assert.match(movie.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(Date.parse(movie.addedDate) >= before);
  assert.ok(Date.parse(movie.addedDate) <= Date.now());
  assert.equal(result.response.headers.get('location'), `/api/movies/${movie.id}`);
  assert.deepEqual(await api.savedMovies(), [movie]);
});

test('GET returns the existing array format and individual stored movie objects', async (t) => {
  const api = await createApiFixture(t);
  expectJson(await api.request('GET', '/api/movies'), 200, []);
  const first = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const second = expectJson(await api.request('POST', '/api/movies', {
    title: 'Inception', releaseYear: 2010, genre: 'Thriller',
  }), 201);
  expectJson(await api.request('GET', '/api/movies'), 200, [first, second]);
  expectJson(await api.request('GET', `/api/movies/${first.id}`), 200, first);
  expectJson(await api.request('GET', `/api/movies/${second.id}`), 200, second);
});

test('PUT partially updates movie information while preserving omitted and server-owned fields', async (t) => {
  const api = await createApiFixture(t);
  const movie = expectJson(await api.request('POST', '/api/movies', {
    ...validInput, rating: 9, review: 'Existing review', isFavorite: true,
  }), 201);
  const patch = {
    title: '  Updated title  ', releaseYear: 2015, genre: 'Drama', duration: 120,
    director: 'Director', posterUrl: 'https://example.com/poster.jpg', description: 'Updated description',
  };
  const expected = { ...movie, ...patch, title: 'Updated title' };
  expectJson(await api.request('PUT', `/api/movies/${movie.id}`, patch), 200, expected);
  expectJson(await api.request('GET', `/api/movies/${movie.id}`), 200, expected);
  assert.deepEqual(await api.savedMovies(), [expected]);
});

test('PUT supports status, ratings, reviews, favorites, watched dates, and explicit clearing', async (t) => {
  const api = await createApiFixture(t);
  const movie = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const path = `/api/movies/${movie.id}`;
  expectJson(await api.request('PUT', path, { status: 'WATCHING' }), 200, { ...movie, status: 'WATCHING' });
  const patch = {
    status: 'WATCHED', rating: 9.5, review: '  Recommended  ', isFavorite: true,
    watchedDate: '2024-06-01T18:30:00+05:30', duration: 169,
  };
  const expected = {
    ...movie, ...patch, review: 'Recommended', watchedDate: '2024-06-01T13:00:00.000Z',
  };
  expectJson(await api.request('PUT', path, patch), 200, expected);
  const cleared = { rating: null, review: '', isFavorite: false, watchedDate: null, duration: null };
  const finalMovie = { ...expected, ...cleared };
  expectJson(await api.request('PUT', path, cleared), 200, finalMovie);
  assert.deepEqual(await api.savedMovies(), [finalMovie]);
});

test('DELETE removes only the requested movie and subsequent lookup/deletion returns 404', async (t) => {
  const api = await createApiFixture(t);
  const first = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const second = expectJson(await api.request('POST', '/api/movies', { ...validInput, title: 'Keep me' }), 201);
  const path = `/api/movies/${first.id}`;
  expectJson(await api.request('DELETE', path), 200, deleted);
  assert.deepEqual(await api.savedMovies(), [second]);
  expectJson(await api.request('GET', path), 404, notFound);
  expectJson(await api.request('DELETE', path), 404, notFound);
  expectJson(await api.request('GET', '/api/movies'), 200, [second]);
});

test('POST rejects invalid bodies without changing the saved file', async (t) => {
  const api = await createApiFixture(t);
  const before = await fs.readFile(api.dataPath);
  const invalidInputs = [
    undefined, null, [], 'movie', {},
    { releaseYear: 2014, genre: 'Drama' },
    { title: 'Movie', genre: 'Drama' },
    { title: 'Movie', releaseYear: 2014 },
    ...[
      { title: '  ' }, { title: null }, { genre: '  ' }, { genre: null },
      { releaseYear: 1887 }, { releaseYear: new Date().getFullYear() + 6 },
      { releaseYear: 2014.5 }, { releaseYear: '2014' },
      { rating: 0 }, { rating: 11 }, { status: 'FINISHED' }, { duration: 0 },
      { watchedDate: '2023-02-29' }, { isFavorite: 'true' }, { director: null }, { unknown: true },
    ].map(patch => ({ ...validInput, ...patch })),
  ];

  for (const input of invalidInputs) {
    const body = expectJson(await api.request('POST', '/api/movies', input), 400);
    assert.equal(body.success, false);
    assert.equal(typeof body.message, 'string');
    assert.ok(body.message.length > 0);
    assert.deepEqual(await fs.readFile(api.dataPath), before);
  }
});

test('PUT rejects invalid partial updates without applying any part of the input', async (t) => {
  const api = await createApiFixture(t);
  const movie = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const before = await fs.readFile(api.dataPath);
  for (const patch of [
    undefined, null, [], {}, { title: '' }, { title: null }, { genre: ' ' }, { genre: null },
    { releaseYear: null }, { releaseYear: 1887 }, { releaseYear: new Date().getFullYear() + 6 },
    { rating: '9' }, { rating: 11 }, { status: 'watched' }, { duration: -1 },
    { isFavorite: 1 }, { watchedDate: 'not a date' }, { review: false },
    { title: 'Must not be saved', unknown: true },
  ]) {
    const body = expectJson(await api.request('PUT', `/api/movies/${movie.id}`, patch), 400);
    assert.equal(body.success, false);
    assert.equal(typeof body.message, 'string');
    assert.deepEqual(await fs.readFile(api.dataPath), before);
  }
});

test('GET, PUT, and DELETE return consistent JSON 404s for nonexistent IDs', async (t) => {
  const api = await createApiFixture(t);
  const before = await fs.readFile(api.dataPath);
  expectJson(await api.request('GET', '/api/movies/missing-id'), 404, notFound);
  expectJson(await api.request('PUT', '/api/movies/missing-id', { title: 'Updated' }), 404, notFound);
  expectJson(await api.request('DELETE', '/api/movies/missing-id'), 404, notFound);
  assert.deepEqual(await fs.readFile(api.dataPath), before);
});

test('POST and PUT reject client-supplied IDs and creation dates without changing records', async (t) => {
  const api = await createApiFixture(t);
  const movie = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const before = await fs.readFile(api.dataPath);
  for (const [field, value] of [['id', 'client-id'], ['addedDate', '2020-01-01T00:00:00.000Z']]) {
    for (const [method, path, input] of [
      ['POST', '/api/movies', { ...validInput, [field]: value }],
      ['PUT', `/api/movies/${movie.id}`, { title: 'Must not change', [field]: value }],
    ]) {
      const body = expectJson(await api.request(method, path, input), 400);
      assert.equal(body.success, false);
      assert.match(body.message, new RegExp(`${field}.*managed by the server`));
      assert.deepEqual(await fs.readFile(api.dataPath), before);
    }
  }
});

test('CRUD changes persist on disk and remain visible after restarting the HTTP listener', async (t) => {
  const api = await createApiFixture(t);
  const movie = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const path = `/api/movies/${movie.id}`;
  const updated = expectJson(await api.request('PUT', path, { review: 'Saved review' }), 200);
  assert.deepEqual(await api.savedMovies(), [updated]);
  await api.stop();
  await api.start();
  expectJson(await api.request('GET', path), 200, updated);
  expectJson(await api.request('DELETE', path), 200, deleted);
  assert.deepEqual(await api.savedMovies(), []);
  await api.stop();
  await api.start();
  expectJson(await api.request('GET', '/api/movies'), 200, []);
});

test('concurrent POST requests persist every movie with a unique ID', async (t) => {
  const api = await createApiFixture(t);
  const results = await Promise.all(Array.from({ length: 12 }, (_, index) => (
    api.request('POST', '/api/movies', { ...validInput, title: `Movie ${index}` })
  )));
  const created = results.map(result => expectJson(result, 201));
  assert.equal(new Set(created.map(movie => movie.id)).size, 12);
  const saved = await api.savedMovies();
  assert.equal(saved.length, 12);
  for (const movie of created) assert.deepEqual(saved.find(item => item.id === movie.id), movie);
  expectJson(await api.request('GET', '/api/movies'), 200, saved);
});

test('concurrent partial updates to the same movie retain every supplied field', async (t) => {
  const api = await createApiFixture(t);
  const movie = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const patches = [
    { title: 'Concurrent title' }, { genre: 'Drama' }, { director: 'Director' },
    { description: 'Description' }, { duration: 120 }, { status: 'WATCHED' },
    { rating: 9 }, { review: 'Review' }, { isFavorite: true }, { watchedDate: '2024-06-01' },
  ];
  const path = `/api/movies/${movie.id}`;
  const responses = await Promise.all(patches.map(patch => api.request('PUT', path, patch)));
  for (const result of responses) expectJson(result, 200);
  const expected = Object.assign({}, movie, ...patches, { watchedDate: '2024-06-01T00:00:00.000Z' });
  expectJson(await api.request('GET', path), 200, expected);
  assert.deepEqual(await api.savedMovies(), [expected]);
});

test('concurrent deletions and updates to different movies retain surviving records', async (t) => {
  const api = await createApiFixture(t);
  const created = await Promise.all(Array.from({ length: 8 }, async (_, index) => (
    expectJson(await api.request('POST', '/api/movies', { ...validInput, title: `Movie ${index}` }), 201)
  )));
  const results = await Promise.all(created.map((movie, index) => (
    index % 2 === 0
      ? api.request('DELETE', `/api/movies/${movie.id}`)
      : api.request('PUT', `/api/movies/${movie.id}`, { rating: 8 })
  )));
  for (const result of results) expectJson(result, 200);
  const saved = await api.savedMovies();
  assert.equal(saved.length, 4);
  for (const [index, movie] of created.entries()) {
    const record = saved.find(item => item.id === movie.id);
    if (index % 2 === 0) assert.equal(record, undefined);
    else assert.deepEqual(record, { ...movie, rating: 8 });
  }
});

test('competing deletes check existence within the queue', async (t) => {
  const api = await createApiFixture(t);
  const movie = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const responses = await Promise.all([
    api.request('DELETE', `/api/movies/${movie.id}`),
    api.request('DELETE', `/api/movies/${movie.id}`),
  ]);
  assert.deepEqual(responses.map(result => result.response.status).sort(), [200, 404]);
  for (const result of responses) {
    expectJson(result, result.response.status, result.response.status === 200 ? deleted : notFound);
  }
  assert.deepEqual(await api.savedMovies(), []);
});

test('a concurrent update cannot resurrect a deleted movie', async (t) => {
  const api = await createApiFixture(t);
  const movie = expectJson(await api.request('POST', '/api/movies', validInput), 201);
  const path = `/api/movies/${movie.id}`;
  const [deletion, update] = await Promise.all([
    api.request('DELETE', path),
    api.request('PUT', path, { review: 'Concurrent review' }),
  ]);
  expectJson(deletion, 200, deleted);
  assert.ok([200, 404].includes(update.response.status));
  if (update.response.status === 404) expectJson(update, 404, notFound);
  else assert.equal(update.body.review, 'Concurrent review');
  assert.deepEqual(await api.savedMovies(), []);
  expectJson(await api.request('GET', path), 404, notFound);
});

test('malformed JSON returns the existing HTTP 400 error response without saving data', async (t) => {
  const api = await createApiFixture(t);
  const response = await fetch(`${api.baseUrl}/api/movies`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken',
    signal: AbortSignal.timeout(3000),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { success: false, message: 'Invalid JSON request body' });
  assert.deepEqual(await api.savedMovies(), []);
});

test('storage failures return generic HTTP 500s, preserve corrupted data, and allow recovery', async (t) => {
  const api = await createApiFixture(t);
  const log = t.mock.method(console, 'error', () => {});
  await fs.writeFile(api.dataPath, '{corrupted');
  for (const [method, path, input] of [
    ['GET', '/api/movies'],
    ['GET', '/api/movies/missing'],
    ['POST', '/api/movies', validInput],
    ['PUT', '/api/movies/missing', { review: 'Not saved' }],
    ['DELETE', '/api/movies/missing'],
  ]) {
    expectJson(await api.request(method, path, input), 500, { success: false, message: 'Internal server error' });
    assert.equal(await fs.readFile(api.dataPath, 'utf8'), '{corrupted');
  }
  assert.equal(log.mock.callCount(), 5);
  await fs.writeFile(api.dataPath, '[]');
  expectJson(await api.request('POST', '/api/movies', validInput), 201);
  assert.equal((await api.savedMovies()).length, 1);
});

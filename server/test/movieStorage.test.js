import assert from 'node:assert/strict';
import test from 'node:test';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { createMovieStorage } from '../src/services/movieStorage.js';
import { createMovie, validateMovieUpdate } from '../src/utils/movieValidation.js';

async function fixture(t, contents, overrides = {}) {
  const directory = await fs.mkdtemp(join(tmpdir(), 'movie-storage-test-'));
  t.after(async () => {
    // Remove only the dedicated directory this test created in the system temp folder.
    assert.equal(dirname(directory), tmpdir());
    await fs.rm(directory, { recursive: true, force: true });
  });
  const filePath = join(directory, 'data', 'movies.json');

  if (contents !== undefined) {
    await fs.mkdir(dirname(filePath));
    await fs.writeFile(filePath, contents);
  }

  return {
    filePath,
    storage: createMovieStorage(filePath, { ...fs, ...overrides }),
  };
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('existing reads return independent arrays and see later file changes', async (t) => {
  const { filePath, storage } = await fixture(t, '[{"title":"Existing"}]');
  const [first, second] = await Promise.all([storage.readMovies(), storage.readMovies()]);
  first[0].title = 'Changed in memory';
  assert.equal(second[0].title, 'Existing');
  assert.equal(await fs.readFile(filePath, 'utf8'), '[{"title":"Existing"}]');
  await fs.writeFile(filePath, '[]');
  assert.deepEqual(await storage.readMovies(), []);
});

test('missing directories/files initialize once and concurrent readers await the completed write', async (t) => {
  const opened = deferred();
  const release = deferred();
  let writes = 0;
  const { filePath, storage } = await fixture(t, undefined, {
    async writeFile(path, contents, options) {
      writes++;
      assert.equal(options.flag, 'wx');
      const handle = await fs.open(path, 'wx');
      opened.resolve();

      try {
        await release.promise;
        await handle.writeFile(contents, 'utf8');
      } finally {
        await handle.close();
      }
    },
  });
  const first = storage.readMovies();
  await opened.promise;
  let completed = 0;
  const readers = Array.from({ length: 8 }, () => storage.readMovies().then(
    value => { completed++; return { value }; },
    error => { completed++; return { error }; },
  ));

  try {
    await nextTurn();
    assert.equal(await fs.readFile(filePath, 'utf8'), '');
    assert.equal(completed, 0);
  } finally {
    release.resolve();
  }

  assert.deepEqual(await first, []);
  for (const result of await Promise.all(readers)) assert.deepEqual(result, { value: [] });
  assert.equal(writes, 1);
  assert.equal(await fs.readFile(filePath, 'utf8'), '[]\n');
});

test('mutations write complete JSON using unique temporary files beside the destination', async (t) => {
  const temporaryPaths = [];
  const { filePath, storage } = await fixture(t, '[]', {
    async rename(from, to) {
      assert.equal(dirname(from), dirname(to));
      assert.match(from, /\.movies\.json\.[0-9a-f-]+\.tmp$/);
      assert.ok(Array.isArray(JSON.parse(await fs.readFile(from, 'utf8'))));
      temporaryPaths.push(from);
      await fs.rename(from, to);
    },
  });
  const result = await storage.mutateMovies(movies => [...movies, { id: 'one' }]);
  assert.deepEqual(result, [{ id: 'one' }]);
  await storage.mutateMovies(movies => [...movies, { id: 'two' }]);
  assert.equal(new Set(temporaryPaths).size, 2);
  assert.deepEqual(await storage.readMovies(), [{ id: 'one' }, { id: 'two' }]);
  assert.deepEqual(await fs.readdir(dirname(filePath)), ['movies.json']);
});

test('concurrent asynchronous mutations cannot lose additions or edits', async (t) => {
  const { storage } = await fixture(t, '[{"id":"counter","count":0}]');
  await Promise.all(Array.from({ length: 25 }, (_, index) => storage.mutateMovies(async (movies) => {
    await nextTurn();
    movies[0].count++;
    movies.push({ id: String(index) });
    return movies;
  })));
  const movies = await storage.readMovies();
  assert.equal(movies[0].count, 25);
  assert.equal(movies.length, 26);
  assert.equal(new Set(movies.map(movie => movie.id)).size, 26);
});

test('validated models and partial updates round-trip without replacing server-owned fields', async (t) => {
  const { storage } = await fixture(t, '[]');
  const movie = createMovie({ title: 'Interstellar', releaseYear: 2014, genre: 'Science fiction' });
  await storage.mutateMovies(movies => [...movies, movie]);
  const patch = validateMovieUpdate({ rating: 9, isFavorite: true });
  await storage.mutateMovies(movies => movies.map(saved => (
    saved.id === movie.id ? { ...saved, ...patch } : saved
  )));
  const [updated] = await storage.readMovies();
  assert.deepEqual(updated, { ...movie, rating: 9, isFavorite: true });
  assert.equal(updated.id, movie.id);
  assert.equal(updated.addedDate, movie.addedDate);
});

test('reads wait for a queued mutation and do not observe its unfinished temporary file', async (t) => {
  const ready = deferred();
  const release = deferred();
  const { storage } = await fixture(t, '[]', {
    async rename(from, to) {
      ready.resolve();
      await release.promise;
      await fs.rename(from, to);
    },
  });
  const mutation = storage.mutateMovies(() => [{ id: 'committed' }]);
  await ready.promise;
  let completed = false;
  const read = storage.readMovies().then(movies => { completed = true; return movies; });

  try {
    await nextTurn();
    assert.equal(completed, false);
  } finally {
    release.resolve();
  }

  await mutation;
  assert.deepEqual(await read, [{ id: 'committed' }]);
});

test('a partial temporary write preserves original bytes, cleans up, and permits retry', async (t) => {
  let fail = true;
  const original = '[ { "id": "saved" } ]\n';
  const { filePath, storage } = await fixture(t, original, {
    async writeFile(path, contents, options) {
      if (fail) {
        await fs.writeFile(path, '{partial', options);
        throw Object.assign(new Error('Simulated disk failure'), { code: 'EIO' });
      }
      return fs.writeFile(path, contents, options);
    },
  });
  await assert.rejects(storage.mutateMovies(() => []), /disk failure/);
  assert.equal(await fs.readFile(filePath, 'utf8'), original);
  assert.deepEqual(await fs.readdir(dirname(filePath)), ['movies.json']);
  fail = false;
  await storage.mutateMovies(movies => [...movies, { id: 'retry' }]);
  assert.equal((await storage.readMovies()).length, 2);
});

test('a failed rename preserves the destination, cleans up, and does not block queued mutations', async (t) => {
  let fail = true;
  const original = '[{"id":"saved"}]';
  const { filePath, storage } = await fixture(t, original, {
    async rename(from, to) {
      if (fail) throw Object.assign(new Error('Simulated rename failure'), { code: 'EACCES' });
      return fs.rename(from, to);
    },
  });
  await assert.rejects(storage.mutateMovies(() => []), /rename failure/);
  assert.equal(await fs.readFile(filePath, 'utf8'), original);
  assert.deepEqual(await fs.readdir(dirname(filePath)), ['movies.json']);
  fail = false;
  await storage.mutateMovies(movies => [...movies, { id: 'retry' }]);
  assert.equal((await storage.readMovies()).length, 2);
});

test('corrupted, empty, or non-array JSON is never overwritten by a mutation', async (t) => {
  for (const contents of ['{broken', '', '{}', 'null']) {
    const { filePath, storage } = await fixture(t, contents);
    let called = false;
    await assert.rejects(storage.readMovies(), /invalid JSON|JSON array/);
    await assert.rejects(storage.mutateMovies(() => { called = true; return []; }), /invalid JSON|JSON array/);
    assert.equal(called, false);
    assert.equal(await fs.readFile(filePath, 'utf8'), contents);
    assert.deepEqual(await fs.readdir(dirname(filePath)), ['movies.json']);
    await fs.writeFile(filePath, '[]');
    assert.deepEqual(await storage.readMovies(), []);
  }
});

test('callback failures, invalid results, and serialization failures leave storage intact', async (t) => {
  const { filePath, storage } = await fixture(t, '[]');
  await assert.rejects(storage.mutateMovies(null), /must be a function/);
  await assert.rejects(storage.mutateMovies(() => { throw new Error('Callback failed'); }), /Callback failed/);
  await assert.rejects(storage.mutateMovies(() => ({})), /must return an array/);
  await assert.rejects(storage.mutateMovies(() => [1n]), /BigInt/);
  assert.equal(await fs.readFile(filePath, 'utf8'), '[]');
  assert.deepEqual(await fs.readdir(dirname(filePath)), ['movies.json']);
  await storage.mutateMovies(() => [{ id: 'recovered' }]);
  assert.deepEqual(await storage.readMovies(), [{ id: 'recovered' }]);
});

test('initialization and read failures surface and subsequent operations can retry', async (t) => {
  let fail = true;
  const { storage } = await fixture(t, undefined, {
    async mkdir(path, options) {
      if (fail) throw Object.assign(new Error('Directory unavailable'), { code: 'EACCES' });
      return fs.mkdir(path, options);
    },
  });
  await assert.rejects(storage.readMovies(), /Directory unavailable/);
  await assert.rejects(storage.mutateMovies(() => []), /Directory unavailable/);
  fail = false;
  assert.deepEqual(await storage.readMovies(), []);
  await storage.mutateMovies(() => [{ id: 'retry' }]);
  assert.deepEqual(await storage.readMovies(), [{ id: 'retry' }]);

  const denied = await fixture(t, '[]', {
    async readFile() { throw Object.assign(new Error('Read denied'), { code: 'EACCES' }); },
  });
  await assert.rejects(denied.storage.mutateMovies(() => []), /Read denied/);
  assert.equal(await fs.readFile(denied.filePath, 'utf8'), '[]');
});

test('failed exclusive initialization retries without overwriting an existing or damaged file', async (t) => {
  let fail = true;
  const { filePath, storage } = await fixture(t, undefined, {
    async writeFile(path, contents, options) {
      if (fail) throw Object.assign(new Error('Initialization write denied'), { code: 'EACCES' });
      return fs.writeFile(path, contents, options);
    },
  });
  await assert.rejects(storage.readMovies(), /Initialization write denied/);
  fail = false;
  assert.deepEqual(await storage.readMovies(), []);
  assert.equal(await fs.readFile(filePath, 'utf8'), '[]\n');

  for (const contents of ['[{"id":"existing"}]', '{damaged']) {
    const competing = await fixture(t, undefined, {
      async writeFile(path, ignored, options) {
        // Simulate a separate creator winning between the missing-file read and wx open.
        await fs.writeFile(path, contents);
        return fs.writeFile(path, '[]\n', options);
      },
    });

    if (contents === '{damaged') {
      await assert.rejects(competing.storage.readMovies(), /invalid JSON/);
    } else {
      assert.deepEqual(await competing.storage.readMovies(), [{ id: 'existing' }]);
    }

    assert.equal(await fs.readFile(competing.filePath, 'utf8'), contents);
  }
});

test('cleanup failures report both errors and leave the queue usable', async (t) => {
  const writeError = new Error('Temporary write failed');
  const cleanupError = new Error('Temporary cleanup failed');
  let fail = true;
  const { filePath, storage } = await fixture(t, '[]', {
    async writeFile(path, contents, options) {
      await fs.writeFile(path, contents, options);
      if (fail) throw writeError;
    },
    async unlink(path) {
      if (fail) throw cleanupError;
      return fs.unlink(path);
    },
  });

  await assert.rejects(storage.mutateMovies(() => [{ id: 'unsaved' }]), (error) => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [writeError, cleanupError]);
    return true;
  });
  assert.equal(await fs.readFile(filePath, 'utf8'), '[]');
  fail = false;
  await storage.mutateMovies(() => [{ id: 'recovered' }]);
  assert.deepEqual(await storage.readMovies(), [{ id: 'recovered' }]);
});

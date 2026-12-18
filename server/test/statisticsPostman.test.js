import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { calculateStatistics } from '../src/utils/movieStatistics.js';

const collection = JSON.parse(await readFile(new URL('../../postman/Movie Watchlist API.postman_collection.json', import.meta.url), 'utf8'));
const folder = collection.item.find(item => item.name === 'Dashboard and Statistics (read-only)');
const now = new Date('2026-01-31T23:59:59Z');

function runAssertions(item, payload, variables) {
  let assertions = 0;
  const pm = {
    collectionVariables: {
      get: key => variables.get(key), set: (key, value) => variables.set(key, value), unset: key => variables.delete(key),
    },
    response: {
      code: 200, json: () => structuredClone(payload),
      headers: { get: key => key === 'Date' ? now.toUTCString() : 'application/json; charset=utf-8' },
    },
    test(name, check) { check(); assertions += 1; },
    expect(actual) {
      return { to: {
        equal: expected => assert.equal(actual, expected),
        // Normalize VM realm prototypes before comparing fixture objects.
        eql: expected => assert.deepEqual(structuredClone(actual), structuredClone(expected)),
      } };
    },
  };
  for (const event of item.event) runInNewContext(event.script.exec.join('\n'), { pm });
  return assertions;
}

test('read-only Postman requests validate empty and mixed fixtures without hardcoded totals', () => {
  assert.equal(folder.item.length, 4);
  assert.ok(folder.item.every(item => item.request.method === 'GET'));
  for (const movies of [[], [
    { id: 'a', title: 'Alpha', genre: ' Drama ', status: 'PLANNED', rating: 8.5, duration: 200, isFavorite: true, addedDate: '2026-01-01' },
    { id: 'b', title: 'Beta', genre: 'DRAMA', status: 'WATCHED', rating: 9.25, duration: 90.5, addedDate: '2026-01-02', watchedDate: '2025-12-31T23:30:00-01:00' },
    { id: 'c', title: 'Gamma', genre: '', status: 'WATCHING', rating: null, watchedDate: '2026-01-15' },
    { id: 'd', title: 'Delta', status: 'WATCHED', watchedDate: '2026-02-30', duration: '200' },
  ]]) {
    const variables = new Map();
    assert.equal(runAssertions(folder.item[0], movies, variables), 1);
    assert.equal(runAssertions(folder.item[1], calculateStatistics(movies, now), variables), 6);
    assert.equal(runAssertions(folder.item[2], calculateStatistics(movies, now), variables), 6);
    assert.equal(runAssertions(folder.item[3], movies, variables), 1);
    assert.equal(variables.size, 0);
  }
});

test('Postman fixture assertions detect incorrect statistics and collection mutations', () => {
  const variables = new Map();
  runAssertions(folder.item[0], [], variables);
  assert.throws(() => runAssertions(folder.item[1], { ...calculateStatistics([], now), totalMovies: 1 }, variables), /1 !== 0/);
  assert.throws(() => runAssertions(folder.item[3], [{ id: 'unexpected' }], variables));
});

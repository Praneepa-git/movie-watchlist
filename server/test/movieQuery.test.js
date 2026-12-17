import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import * as fs from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { movieSortValues, parseMovieQuery, queryMovies } from '../src/utils/movieQuery.js';
import { MovieValidationError } from '../src/utils/movieValidation.js';

const movies = [
  { id: 'c', title: 'gamma', genre: 'Drama', releaseYear: 2000, status: 'PLANNED', rating: null, addedDate: '2026-03-01T00:00:00Z' },
  { id: 'b', title: 'Alpha', genre: 'SCI-FI', releaseYear: 2014, status: 'WATCHED', rating: 9, addedDate: '2026-01-01T00:00:00Z' },
  { id: 'a', title: 'alpha', genre: 'Sci-fi', releaseYear: 2014, status: 'WATCHING', rating: 8.5, addedDate: '2026-01-01T00:00:00Z' },
  { id: 'd', title: 'Beta', genre: 'Drama', releaseYear: 2010, status: 'WATCHED', rating: 9, addedDate: '2026-02-01T00:00:00Z' },
  { id: 'e', title: 'Unrated', genre: 'Comedy', releaseYear: 2020, status: 'PLANNED', addedDate: null },
];
const ids = (result) => result.map(movie => movie.id);

test('title search is case-insensitive, partial and literal; blank search retains default order', () => {
  assert.deepEqual(ids(queryMovies(movies, parseMovieQuery({ search: ' AL ' }))), ['b', 'a']);
  assert.deepEqual(queryMovies(movies, parseMovieQuery({ search: '.*' })), []);
  assert.deepEqual(ids(queryMovies(movies, parseMovieQuery({ search: '  ' }))), ['c', 'b', 'a', 'd', 'e']);
});

test('each filter follows its contract and combined filters use AND logic', () => {
  for (const [query, expected] of [
    [{ genre: 'sci-FI' }, ['b', 'a']], [{ genre: 'sci' }, []],
    [{ releaseYear: '2014' }, ['b', 'a']], [{ status: 'WATCHED' }, ['b', 'd']],
    [{ minRating: '9' }, ['b', 'd']], [{ minRating: '8.5' }, ['b', 'a', 'd']],
    [{ search: 'AL', genre: 'sCi-Fi', releaseYear: '2014', status: 'WATCHED', minRating: '9' }, ['b']],
    [{ genre: 'Comedy', minRating: '1' }, []],
  ]) assert.deepEqual(ids(queryMovies(movies, parseMovieQuery(query))), expected);
});

test('every sort has deterministic order and both rating directions keep unrated movies last', () => {
  const expected = {
    added_desc: ['c', 'd', 'b', 'a', 'e'], added_asc: ['b', 'a', 'd', 'c', 'e'],
    title_asc: ['b', 'a', 'd', 'c', 'e'], title_desc: ['e', 'c', 'd', 'b', 'a'],
    year_desc: ['e', 'b', 'a', 'd', 'c'], year_asc: ['c', 'd', 'b', 'a', 'e'],
    rating_desc: ['b', 'd', 'a', 'c', 'e'], rating_asc: ['a', 'b', 'd', 'c', 'e'],
  };
  for (const sort of movieSortValues) assert.deepEqual(ids(queryMovies(movies, parseMovieQuery({ sort }))), expected[sort]);
  const tied = [{ ...movies[1], id: 'z' }, { ...movies[1], id: 'x' }];
  assert.deepEqual(ids(queryMovies(tied, { sort: 'rating_desc' })), ['x', 'z']);
});

test('filtering and sorting never mutate the stored collection or its records', () => {
  const frozen = Object.freeze(movies.map(movie => Object.freeze({ ...movie })));
  for (const sort of movieSortValues) queryMovies(frozen, { sort });
  assert.deepEqual(ids(frozen), ['c', 'b', 'a', 'd', 'e']);
  assert.notEqual(queryMovies(frozen, {}), frozen);
});

const invalidQueries = [
  { search: ['a', 'b'] }, { search: {} }, { genre: '' }, { genre: ['Drama', 'Comedy'] },
  { releaseYear: '' }, { releaseYear: '1887' }, { releaseYear: String(new Date().getFullYear() + 6) },
  { releaseYear: '2014.5' }, { releaseYear: 'NaN' }, { releaseYear: '0x7de' },
  { status: '' }, { status: 'watched' }, { status: 'UNKNOWN' },
  { minRating: '' }, { minRating: '0' }, { minRating: '10.01' }, { minRating: 'Infinity' }, { minRating: '0x9' },
  { sort: '' }, { sort: 'unknown' }, { extra: 'value' },
];

test('invalid, repeated and unsupported parameters raise the existing validation error', () => {
  for (const query of invalidQueries) assert.throws(() => parseMovieQuery(query), MovieValidationError);
  assert.equal(parseMovieQuery({ releaseYear: '1888', minRating: '1' }).releaseYear, 1888);
  assert.equal(parseMovieQuery({ releaseYear: String(new Date().getFullYear() + 5), minRating: '10' }).minRating, 10);
});

test('GET query integration returns raw arrays and JSON 400s while fixture storage stays byte-identical', async (t) => {
  const serverRoot = fileURLToPath(new URL('..', import.meta.url));
  const directory = await fs.mkdtemp(join(serverRoot, '.query-test-'));
  let server;
  t.after(async () => {
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    assert.equal(dirname(directory), serverRoot.replace(/[\\/]$/, ''));
    await fs.rm(directory, { recursive: true, force: true });
  });
  await fs.cp(join(serverRoot, 'src'), join(directory, 'src'), { recursive: true });
  const dataPath = join(directory, 'data', 'movies.json');
  await fs.mkdir(dirname(dataPath));
  const before = `${JSON.stringify(movies, null, 2)}\n`;
  await fs.writeFile(dataPath, before);
  const { default: app } = await import(pathToFileURL(join(directory, 'src', 'app.js')));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/movies`;
  for (const [query, expected] of [
    ['', ['c', 'b', 'a', 'd', 'e']], ['?search=AL&genre=SCI-fi&releaseYear=2014&status=WATCHED&minRating=9', ['b']],
    ['?search=absent', []], ['?minRating=8.5&sort=rating_asc', ['a', 'b', 'd']],
  ]) {
    const response = await fetch(base + query);
    assert.equal(response.status, 200);
    assert.deepEqual(ids(await response.json()), expected);
  }
  for (const query of ['?status=INVALID', '?minRating=0', '?releaseYear=no', '?sort=bad', '?genre=', '?search=a&search=b', '?genre[name]=Drama', '?unsupported=1']) {
    const response = await fetch(base + query);
    assert.equal(response.status, 400, query);
    const error = await response.json();
    assert.equal(error.success, false);
    assert.equal(typeof error.message, 'string');
  }
  assert.equal(await fs.readFile(dataPath, 'utf8'), before);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateStatistics } from '../src/utils/movieStatistics.js';

const now = new Date('2026-02-28T23:59:59Z');
const movie = (id, fields = {}) => ({ id, title: id, genre: 'Drama', status: 'PLANNED', ...fields });

test('summary counts, decimals, favorites and watched time include only eligible values', () => {
  const movies = [
    movie('a', { rating: 8.5, isFavorite: true, duration: 100 }),
    movie('b', { status: 'WATCHING', rating: 9.25, isFavorite: true, duration: 200 }),
    movie('c', { status: 'WATCHED', rating: null, duration: 90.5 }),
    movie('d', { status: 'WATCHED', rating: 0, duration: 30 }),
    movie('e', { status: 'WATCHED', rating: '10', duration: '60' }),
    movie('f', { status: 'WATCHED', rating: 11, duration: -10 }),
    movie('g', { status: 'WATCHED', rating: NaN, duration: Infinity }),
    movie('h', { status: 'WATCHED', rating: Infinity, isFavorite: 'true' }),
  ];
  const before = structuredClone(movies);
  const stats = calculateStatistics(movies, now);
  assert.equal(stats.totalMovies, 8);
  assert.equal(stats.plannedMovies, 1);
  assert.equal(stats.watchingMovies, 1);
  assert.equal(stats.watchedMovies, 6);
  assert.equal(stats.watchlistCount, 2);
  assert.equal(stats.favoriteMovies, 2);
  assert.equal(stats.ratedMovies, 2);
  assert.equal(stats.averageRating, 8.875);
  assert.equal(stats.completionPercentage, 75);
  assert.equal(stats.totalWatchedDuration, 120.5);
  assert.deepEqual(stats.statusDistribution, [
    { status: 'PLANNED', count: 1 }, { status: 'WATCHING', count: 1 }, { status: 'WATCHED', count: 6 },
  ]);
  assert.deepEqual(movies, before);
});

test('empty and partial legacy collections are zero safe without inventing ratings or dates', () => {
  const empty = calculateStatistics([], now);
  for (const field of ['totalMovies', 'watchlistCount', 'favoriteMovies', 'ratedMovies', 'totalWatchedDuration', 'completionPercentage']) assert.equal(empty[field], 0);
  assert.equal(empty.averageRating, null);
  assert.deepEqual(empty.genreDistribution, []);
  assert.deepEqual(empty.recentlyAddedMovies, []);
  assert.equal(empty.monthlyActivity.length, 6);
  assert.ok(empty.monthlyActivity.every(entry => entry.count === 0));
  const partial = calculateStatistics([{}, movie('watched', { status: 'WATCHED' }), null, 'legacy'], now);
  assert.equal(partial.totalMovies, 4);
  assert.equal(partial.watchedMovies, 1);
  assert.equal(partial.completionPercentage, 25);
  assert.equal(partial.totalWatchedDuration, 0);
  assert.equal(partial.averageRating, null);
  assert.ok(partial.monthlyActivity.every(entry => entry.count === 0));
});

test('genre grouping trims and merges case with stable labels and ordering', () => {
  const movies = [' Drama ', 'DRAMA', 'drama', 'Action', ' action ', '', null, 'Unspecified'].map((genre, index) => movie(String(index), { genre }));
  const expected = [{ genre: 'action', count: 2 }, { genre: 'drama', count: 3 }, { genre: 'unspecified', count: 3 }];
  assert.deepEqual(calculateStatistics(movies, now).genreDistribution, expected);
  assert.deepEqual(calculateStatistics([...movies].reverse(), now).genreDistribution, expected);
});

test('monthly activity spans six UTC calendar months across year and offset boundaries', () => {
  const movies = [
    movie('start', { status: 'WATCHED', watchedDate: '2025-09-01' }),
    movie('offset', { status: 'WATCHED', watchedDate: '2026-01-01T00:30:00+01:00' }),
    movie('end', { status: 'WATCHED', watchedDate: '2026-02-28T23:59:59Z' }),
    movie('too-old', { status: 'WATCHED', watchedDate: '2025-08-31T23:59:59Z' }),
    movie('future', { status: 'WATCHED', watchedDate: '2026-03-01' }),
    movie('not-watched', { watchedDate: '2026-01-01' }),
    ...[null, '', 'bad', '2026-02-30', '2026-02-29', '2026-02-01T12:00:00', 0].map((watchedDate, index) => movie(`invalid-${index}`, { status: 'WATCHED', watchedDate })),
  ];
  assert.deepEqual(calculateStatistics(movies, now).monthlyActivity, [
    { month: '2025-09', count: 1 }, { month: '2025-10', count: 0 }, { month: '2025-11', count: 0 },
    { month: '2025-12', count: 1 }, { month: '2026-01', count: 0 }, { month: '2026-02', count: 1 },
  ]);
});

test('month windows handle January, leap years and day 31 without overflow', () => {
  assert.deepEqual(calculateStatistics([], new Date('2026-01-31T23:30:00-02:00')).monthlyActivity.map(entry => entry.month), ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(calculateStatistics([], new Date('2026-01-31T23:30:00Z')).monthlyActivity.map(entry => entry.month), ['2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01']);
  const stats = calculateStatistics([movie('leap', { status: 'WATCHED', watchedDate: '2024-02-29' })], new Date('2024-03-31T12:00:00Z'));
  assert.equal(stats.monthlyActivity.find(entry => entry.month === '2024-02').count, 1);
});

test('recent movies use descending dates, deterministic title/ID ties and missing dates last', () => {
  const movies = [
    movie('missing', { addedDate: null }), movie('invalid', { addedDate: '2026-02-30' }),
    movie('z', { addedDate: '2026-02-02', title: 'alpha' }),
    movie('b', { addedDate: '2026-02-02', title: 'Alpha' }),
    movie('a', { addedDate: '2026-02-02', title: 'Alpha' }),
    movie('newest', { addedDate: '2026-02-03' }), movie('oldest', { addedDate: '2025-01-01' }),
  ];
  const before = [...movies];
  assert.deepEqual(calculateStatistics(movies, now).recentlyAddedMovies.map(entry => entry.id), ['newest', 'a', 'b', 'z', 'oldest']);
  assert.deepEqual(calculateStatistics([...movies].reverse(), now).recentlyAddedMovies.map(entry => entry.id), ['newest', 'a', 'b', 'z', 'oldest']);
  assert.deepEqual(movies, before);
  assert.deepEqual(calculateStatistics([movie('only')], now).recentlyAddedMovies.map(entry => entry.id), ['only']);
});

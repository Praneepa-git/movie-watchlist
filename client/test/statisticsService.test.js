import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { getStatistics } from '../src/services/statisticsService.js'
import { averageRatingText, formatCount, genreLabel, watchedTimeText } from '../src/utils/statisticsDisplay.js'
import { calculateStatistics } from '../../server/src/utils/movieStatistics.js'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('statistics service uses a relative unfiltered GET and preserves cancellation', async () => {
  const controller = new AbortController()
  const expected = calculateStatistics([])
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/statistics')
    assert.equal(options.method, 'GET')
    assert.equal(options.signal, controller.signal)
    return Response.json(expected)
  }
  assert.deepEqual(await getStatistics({ signal: controller.signal, search: 'ignored', status: 'WATCHED' }), expected)
});

test('malformed summary and chart data become recoverable API errors', async () => {
  const valid = calculateStatistics([])
  for (const data of [null, [], {},
    { ...valid, totalMovies: -1 }, { ...valid, averageRating: 11 },
    { ...valid, completionPercentage: 101 }, { ...valid, totalWatchedDuration: '120' },
    { ...valid, genreDistribution: [null] }, { ...valid, statusDistribution: [{ status: 'unknown', count: 1 }] },
    { ...valid, monthlyActivity: [] }, { ...valid, monthlyActivity: valid.monthlyActivity.map(entry => ({ ...entry, month: '2026-99' })) },
    { ...valid, recentlyAddedMovies: [null] },
  ]) {
    globalThis.fetch = async () => Response.json(data)
    await assert.rejects(getStatistics(), { code: 'INVALID_RESPONSE' })
  }
})

test('statistics errors retain storage messages and cancellation stays control flow', async () => {
  globalThis.fetch = async () => Response.json({ success: false, message: 'Internal server error' }, { status: 500 })
  await assert.rejects(getStatistics(), { status: 500, message: 'Internal server error' })
  const cancelled = new DOMException('Cancelled', 'AbortError')
  globalThis.fetch = async () => { throw cancelled }
  await assert.rejects(getStatistics(), error => error === cancelled)
})

test('display helpers show unrated collections and round decimal totals before splitting hours', () => {
  assert.equal(averageRatingText({ averageRating: null }), 'No rated movies')
  assert.equal(averageRatingText({ averageRating: 8.875 }), '8.88 / 10')
  assert.equal(watchedTimeText(0), '0h 0m')
  assert.equal(watchedTimeText(125), '2h 5m')
  assert.equal(watchedTimeText(119.75), '2h 0m')
  assert.equal(formatCount(1), '1 movie')
  assert.equal(formatCount(0), '0 movies')
  assert.equal(formatCount(1, 'rated movie'), '1 rated movie')
  assert.equal(genreLabel('science fiction / sci-fi'), 'Science Fiction / Sci-Fi')
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatDuration,
  formatMovieDate,
  formatOptionalText,
  formatRating,
  getPosterSource,
} from '../src/utils/movieDisplay.js'

test('poster sources accept explicit web URLs and local public assets', () => {
  assert.equal(getPosterSource(' https://example.com/poster.jpg '), 'https://example.com/poster.jpg')
  assert.equal(getPosterSource('http://example.com/poster.jpg'), 'http://example.com/poster.jpg')
  assert.equal(getPosterSource('/posters/local.jpg'), '/posters/local.jpg')
})

test('missing, malformed and unsupported poster sources select the local fallback', () => {
  for (const value of [undefined, null, '', '  ', 123, 'not-a-url', 'https://', 'javascript:alert(1)', 'data:image/png;base64,test', '//example.com/poster.jpg', '/\\example.com/poster.jpg']) {
    assert.equal(getPosterSource(value), null)
  }
})

test('ratings preserve valid decimals and do not invent a rating for missing or invalid values', () => {
  assert.equal(formatRating(1), '1 / 10')
  assert.equal(formatRating(9.5), '9.5 / 10')
  assert.equal(formatRating(10), '10 / 10')
  for (const value of [undefined, null, '', '8', 0, -1, 11, NaN, Infinity]) {
    assert.equal(formatRating(value), 'Not rated')
  }
})

test('duration and optional text handle absent values without rendering null or undefined', () => {
  assert.equal(formatDuration(1), '1 minute')
  assert.equal(formatDuration(123.5), '123.5 minutes')
  for (const value of [undefined, null, '123', 0, -1, NaN, Infinity]) {
    assert.equal(formatDuration(value), 'Not recorded')
  }
  assert.equal(formatOptionalText(' A director '), 'A director')
  for (const value of [undefined, null, '', '  ', 123]) {
    assert.equal(formatOptionalText(value), 'Not recorded')
  }
  assert.equal(formatOptionalText(null, 'No review yet.'), 'No review yet.')
})

test('dates are readable in UTC without shifting a normalized watched date', () => {
  assert.equal(formatMovieDate('2026-12-17T00:00:00.000Z'), 'Dec 17, 2026')
  assert.equal(formatMovieDate('2026-12-17T23:30:00-02:00'), 'Dec 18, 2026')
  for (const value of [undefined, null, '', 'not-a-date', 0]) {
    assert.equal(formatMovieDate(value), 'Not recorded')
  }
})

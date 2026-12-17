import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMovie } from '../../server/src/utils/movieValidation.js'
import { createMovieFormValues, validateMovieForm } from '../src/utils/movieFormValidation.js'

function validValues(changes = {}) {
  return { ...createMovieFormValues(), title: ' Test movie ', releaseYear: '2000', genre: ' Drama ', ...changes }
}

test('form defaults match backend status and favorite defaults', () => {
  const values = createMovieFormValues()
  assert.equal(values.status, 'PLANNED')
  assert.equal(values.isFavorite, false)
  assert.equal(values.duration, '')
  assert.equal(values.rating, '')
  assert.equal(values.watchedDate, '')
})

test('only title, release year and genre are required', () => {
  const result = validateMovieForm(createMovieFormValues())
  assert.deepEqual(Object.keys(result.errors).sort(), ['genre', 'releaseYear', 'title'])
  assert.equal(result.payload, null)
  const blank = validateMovieForm(validValues({ title: '  ', genre: '  ' }))
  assert.ok(blank.errors.title)
  assert.ok(blank.errors.genre)
})

test('release year uses backend integer boundaries and a moving five-year window', () => {
  for (const year of ['1888', '2031']) {
    assert.deepEqual(validateMovieForm(validValues({ releaseYear: year }), 2026).errors, {})
  }
  for (const year of ['1887', '2032', '2000.5', 'text', 'Infinity']) {
    assert.ok(validateMovieForm(validValues({ releaseYear: year }), 2026).errors.releaseYear)
  }
  assert.ok(!validateMovieForm(validValues({ releaseYear: '2032' }), 2027).errors.releaseYear)
})

test('duration must be positive and rating must be between one and ten', () => {
  for (const duration of ['0', '-1', 'NaN', 'Infinity']) {
    assert.ok(validateMovieForm(validValues({ duration })).errors.duration)
  }
  for (const rating of ['0', '-1', '10.01', 'NaN', 'Infinity']) {
    assert.ok(validateMovieForm(validValues({ rating })).errors.rating)
  }
  for (const rating of ['1', '9.25', '10']) {
    assert.deepEqual(validateMovieForm(validValues({ duration: '90.5', rating })).errors, {})
  }
})

test('optional blanks become null for numeric/date fields and trimmed strings elsewhere', () => {
  const { payload, errors } = validateMovieForm(validValues({ duration: ' ', rating: ' ', watchedDate: ' ', director: ' Director ', description: ' Notes ', review: ' Review ' }))
  assert.deepEqual(errors, {})
  assert.equal(payload.title, 'Test movie')
  assert.equal(payload.genre, 'Drama')
  assert.equal(payload.releaseYear, 2000)
  assert.equal(payload.duration, null)
  assert.equal(payload.rating, null)
  assert.equal(payload.watchedDate, null)
  assert.equal(payload.posterUrl, '')
  assert.equal(payload.director, 'Director')
  assert.equal(payload.description, 'Notes')
  assert.equal(payload.review, 'Review')
  // The backend validator is pure: checking the payload does not touch movie storage.
  assert.equal(createMovie(payload).status, 'PLANNED')
})

test('payloads omit server-owned and UI-only fields', () => {
  const { payload } = validateMovieForm(validValues({ id: 'forbidden', addedDate: 'forbidden', localValue: 'not an API field' }))
  assert.ok(!Object.hasOwn(payload, 'id'))
  assert.ok(!Object.hasOwn(payload, 'addedDate'))
  assert.ok(!Object.hasOwn(payload, 'localValue'))
  assert.doesNotThrow(() => createMovie(payload))
})

test('poster URLs allow HTTP/HTTPS and reject other schemes and malformed URLs', () => {
  for (const posterUrl of ['https://example.com/poster.jpg', 'http://localhost/poster.jpg', ' HTTPS://example.com/poster.jpg ']) {
    assert.deepEqual(validateMovieForm(validValues({ posterUrl })).errors, {})
  }
  for (const posterUrl of ['javascript:alert(1)', 'data:image/png;base64,test', '/poster.jpg', '//example.com/poster.jpg', 'not-a-url', 'https://', 'http:example.com']) {
    assert.ok(validateMovieForm(validValues({ posterUrl })).errors.posterUrl)
  }
})

test('watched dates validate leap years and real calendar days without imposing a future-date limit', () => {
  for (const watchedDate of ['2024-02-29', '2026-12-31', '0001-01-01', '2099-12-31']) {
    const result = validateMovieForm(validValues({ watchedDate }))
    assert.deepEqual(result.errors, {})
    assert.doesNotThrow(() => createMovie(result.payload))
  }
  for (const watchedDate of ['2023-02-29', '2026-02-30', '2026-13-01', '2026-00-01', '2026-01-00', '0000-01-01', '2026-1-1', 'not-a-date']) {
    assert.ok(validateMovieForm(validValues({ watchedDate })).errors.watchedDate)
  }
})

test('status, rating, favorite and watched date remain independent, as on the backend', () => {
  for (const status of ['PLANNED', 'WATCHING', 'WATCHED']) {
    const result = validateMovieForm(validValues({ status, rating: '8.5', isFavorite: true, watchedDate: '2099-01-01' }))
    assert.deepEqual(result.errors, {})
    assert.doesNotThrow(() => createMovie(result.payload))
  }
  assert.ok(validateMovieForm(validValues({ status: 'INVALID' })).errors.status)
  assert.ok(validateMovieForm(validValues({ isFavorite: 'false' })).errors.isFavorite)
})

test('initial movie values can seed the reusable form without sending identifiers', () => {
  const values = createMovieFormValues({ ...createMovie(validateMovieForm(validValues()).payload), rating: 7.5, duration: 100.5, watchedDate: '2026-12-17T00:00:00.000Z' })
  assert.equal(values.rating, '7.5')
  assert.equal(values.duration, '100.5')
  assert.equal(values.watchedDate, '2026-12-17')
  assert.ok(!Object.hasOwn(values, 'id'))
  assert.ok(!Object.hasOwn(values, 'addedDate'))
})

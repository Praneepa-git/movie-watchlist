import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMovieFormValues, getMovieUpdates, validateMovieForm } from '../src/utils/movieFormValidation.js'
import { selectMovies } from '../src/utils/movieCollections.js'

const original = {
  id: 'original', title: 'A movie', releaseYear: 2000, genre: 'Drama', director: 'Director',
  duration: 120, posterUrl: '', description: 'Description', status: 'WATCHED', rating: 8.5,
  review: 'Review', isFavorite: true, watchedDate: '2026-12-18T12:34:56.789Z', addedDate: '2026-01-01T00:00:00.000Z',
}

test('unchanged edit values produce no PUT fields and preserve the complete watched timestamp', () => {
  const values = createMovieFormValues(original)
  assert.equal(values.watchedDate, '2026-12-18')
  assert.deepEqual(validateMovieForm(values, 2026, original), { errors: {}, payload: {} })
})

test('edits contain only changed editable fields with normalized types', () => {
  const values = { ...createMovieFormValues(original), title: ' New title ', rating: '9.25', duration: '', isFavorite: false }
  assert.deepEqual(validateMovieForm(values, 2026, original).payload, { title: 'New title', duration: null, rating: 9.25, isFavorite: false })
  assert.deepEqual(getMovieUpdates({ id: 'bad', addedDate: 'bad', arbitrary: true }, original), {})
})

test('watched dates change or clear only when explicitly edited', () => {
  const values = createMovieFormValues(original)
  assert.deepEqual(validateMovieForm({ ...values, watchedDate: '' }, 2026, original).payload, { watchedDate: null })
  assert.deepEqual(validateMovieForm({ ...values, watchedDate: '2026-12-19' }, 2026, original).payload, { watchedDate: '2026-12-19' })
  assert.deepEqual(validateMovieForm({ ...values, status: 'WATCHING' }, 2026, original).payload, { status: 'WATCHING' })
})

test('legacy optional values remain untouched, while changed invalid fields are rejected', () => {
  const legacy = { ...original, posterUrl: '/local-poster.png' }
  const values = createMovieFormValues(legacy)
  assert.deepEqual(validateMovieForm({ ...values, title: 'Changed' }, 2026, legacy), { errors: {}, payload: { title: 'Changed' } })
  assert.ok(validateMovieForm({ ...values, rating: '0' }, 2026, legacy).errors.rating)
  assert.ok(validateMovieForm({ ...values, watchedDate: '2026-02-30' }, 2026, legacy).errors.watchedDate)
})

const movies = [
  { id: 'planned', status: 'PLANNED', isFavorite: true },
  { id: 'watching', status: 'WATCHING', isFavorite: false },
  { id: 'old', status: 'WATCHED', watchedDate: '2025-01-01', isFavorite: true },
  { id: 'missing', status: 'WATCHED', watchedDate: null },
  { id: 'new', status: 'WATCHED', watchedDate: '2026-01-01' },
  { id: 'invalid', status: 'WATCHED', watchedDate: 'invalid' },
]

test('watchlist and favorite membership are independent of each other', () => {
  assert.deepEqual(selectMovies(movies, 'watchlist').map((movie) => movie.id), ['planned', 'watching'])
  assert.deepEqual(selectMovies(movies, 'favorites').map((movie) => movie.id), ['planned', 'old'])
})

test('watched history sorts dates descending with absent/invalid dates last without mutating input', () => {
  assert.deepEqual(selectMovies(movies, 'watched').map((movie) => movie.id), ['new', 'old', 'missing', 'invalid'])
  assert.deepEqual(movies.map((movie) => movie.id), ['planned', 'watching', 'old', 'missing', 'new', 'invalid'])
  assert.deepEqual(selectMovies([], 'favorites'), [])
})

import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { ApiError, apiRequest } from '../src/services/apiClient.js'
import {
  createMovie,
  deleteMovie,
  getMovieById,
  getMovies,
  updateMovie,
} from '../src/services/movieService.js'

const originalFetch = globalThis.fetch
const movie = {
  id: 'test-movie',
  title: 'Test movie',
  releaseYear: 2000,
  genre: 'Drama',
  status: 'PLANNED',
}

afterEach(() => {
  globalThis.fetch = originalFetch
})

test('query options use URLSearchParams, omit blank values and preserve cancellation signals', async () => {
  const controller = new AbortController()
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(url, 'http://localhost')
    assert.equal(parsed.pathname, '/api/movies')
    assert.equal(parsed.searchParams.get('search'), 'A & B?')
    assert.equal(parsed.searchParams.get('genre'), 'Science fiction')
    assert.equal(parsed.searchParams.get('releaseYear'), '2014')
    assert.equal(parsed.searchParams.get('minRating'), '8.5')
    assert.equal(parsed.searchParams.get('sort'), 'rating_desc')
    assert.equal(parsed.searchParams.has('status'), false)
    assert.equal(parsed.searchParams.has('unsupported'), false)
    assert.equal(options.signal, controller.signal)
    return Response.json([])
  }
  assert.deepEqual(await getMovies({ search: ' A & B? ', genre: 'Science fiction', releaseYear: 2014, minRating: 8.5, status: '', sort: 'rating_desc', unsupported: 'ignored', signal: controller.signal }), [])
})

test('collection reads use relative URLs and return raw arrays, including empty collections', async () => {
  const controller = new AbortController()
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/movies')
    assert.equal(options.method, 'GET')
    assert.equal(options.headers.Accept, 'application/json')
    assert.equal(options.signal, controller.signal)
    assert.equal(options.body, undefined)
    return Response.json([movie])
  }
  assert.deepEqual(await getMovies({ signal: controller.signal }), [movie])

  globalThis.fetch = async () => Response.json([])
  assert.deepEqual(await getMovies(), [])
})

test('individual reads encode IDs as one path segment and return a raw movie object', async () => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/movies/movie%2Fid%3Fquery%23fragment')
    assert.equal(options.method, 'GET')
    return Response.json(movie)
  }
  assert.deepEqual(await getMovieById('movie/id?query#fragment'), movie)
  await assert.rejects(getMovieById(''), TypeError)
})

test('creation sends JSON and accepts a 201 raw movie response', async () => {
  const input = { title: 'Test movie', releaseYear: 2000, genre: 'Drama' }
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/movies')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(options.body), input)
    return Response.json(movie, { status: 201 })
  }
  assert.deepEqual(await createMovie(input), movie)
})

test('partial updates preserve explicit nulls without adding fields or defaults', async () => {
  const updates = { rating: null, isFavorite: true }
  const controller = new AbortController()
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/movies/test-movie')
    assert.equal(options.method, 'PUT')
    assert.equal(options.signal, controller.signal)
    assert.deepEqual(JSON.parse(options.body), updates)
    return Response.json({ ...movie, ...updates })
  }
  assert.deepEqual(await updateMovie(movie.id, updates, { signal: controller.signal }), {
    ...movie, ...updates,
  })
})

test('deletion accepts the backend success envelope', async () => {
  const result = { success: true, message: 'Movie deleted successfully' }
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/movies/test-movie')
    assert.equal(options.method, 'DELETE')
    assert.equal(options.body, undefined)
    return Response.json(result)
  }
  assert.deepEqual(await deleteMovie(movie.id), result)
})

test('HTTP errors preserve backend messages and status codes', async () => {
  for (const status of [400, 404, 500]) {
    globalThis.fetch = async () => Response.json({ success: false, message: 'Backend message' }, { status })
    await assert.rejects(getMovies(), (error) => {
      assert.ok(error instanceof ApiError)
      assert.equal(error.message, 'Backend message')
      assert.equal(error.status, status)
      assert.equal(error.code, 'HTTP_ERROR')
      return true
    })
  }
})

test('non-JSON proxy errors and missing error messages produce useful HTTP fallbacks', async () => {
  for (const response of [new Response('Proxy unavailable', { status: 502 }), Response.json({}, { status: 500 })]) {
    globalThis.fetch = async () => response
    await assert.rejects(getMovies(), (error) => {
      assert.equal(error.code, 'HTTP_ERROR')
      assert.match(error.message, /HTTP (500|502)/)
      return true
    })
  }
})

test('network failures have an actionable message and preserve the original cause', async () => {
  const failure = new TypeError('Failed to fetch')
  globalThis.fetch = async () => { throw failure }
  await assert.rejects(getMovies(), (error) => {
    assert.equal(error.code, 'NETWORK_ERROR')
    assert.equal(error.cause, failure)
    assert.match(error.message, /try again/)
    return true
  })
})

test('invalid JSON, empty bodies and incorrect content types are rejected on successful responses', async () => {
  for (const response of [
    new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    new Response(''),
    new Response('[]', { headers: { 'Content-Type': 'text/html' } }),
  ]) {
    globalThis.fetch = async () => response
    await assert.rejects(getMovies(), { code: 'INVALID_RESPONSE' })
  }
})

test('invalid collection envelopes, malformed records and duplicate IDs are rejected', async () => {
  for (const payload of [
    { data: [movie] }, null, [null], [{ ...movie, releaseYear: '2000' }],
    [{ ...movie, title: '' }], [{ ...movie, status: 'UNKNOWN' }], [movie, movie],
  ]) {
    globalThis.fetch = async () => Response.json(payload)
    await assert.rejects(getMovies(), { code: 'INVALID_RESPONSE' })
  }
})

test('individual movie and deletion responses validate their expected shapes', async () => {
  globalThis.fetch = async () => Response.json([])
  await assert.rejects(getMovieById(movie.id), { code: 'INVALID_RESPONSE' })
  await assert.rejects(createMovie({}), { code: 'INVALID_RESPONSE' })
  await assert.rejects(updateMovie(movie.id, {}), { code: 'INVALID_RESPONSE' })

  globalThis.fetch = async () => Response.json({ success: true })
  await assert.rejects(deleteMovie(movie.id), { code: 'INVALID_RESPONSE' })
})

test('request cancellation is rethrown without turning it into a user-facing failure', async () => {
  const cancelled = new DOMException('Request cancelled', 'AbortError')
  globalThis.fetch = async () => { throw cancelled }
  await assert.rejects(getMovies(), (error) => error === cancelled)

  const controller = new AbortController()
  const reason = new Error('Navigation cancelled the request')
  controller.abort(reason)
  globalThis.fetch = async () => { throw reason }
  await assert.rejects(getMovies({ signal: controller.signal }), (error) => error === reason)
})

test('cancellation and connection loss during body reading are handled separately', async () => {
  const cancelled = new DOMException('Request cancelled', 'AbortError')
  globalThis.fetch = async () => ({ ok: true, json: async () => { throw cancelled } })
  await assert.rejects(getMovies(), (error) => error === cancelled)

  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => { throw new TypeError('Connection lost') } })
  await assert.rejects(apiRequest('/movies'), { code: 'NETWORK_ERROR' })
})

import { ApiError, apiRequest } from './apiClient.js'

const movieStatuses = new Set(['PLANNED', 'WATCHING', 'WATCHED'])

function invalidResponse() {
  return new ApiError('The movie service returned invalid movie data. Please try again.', {
    code: 'INVALID_RESPONSE',
  })
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function validateMovie(movie) {
  // Check the fields consumers rely on without duplicating backend input validation.
  if (!movie || typeof movie !== 'object' || Array.isArray(movie)
    || !isNonEmptyString(movie.id) || !isNonEmptyString(movie.title)
    || !isNonEmptyString(movie.genre) || !Number.isInteger(movie.releaseYear)
    || !movieStatuses.has(movie.status)) {
    throw invalidResponse()
  }

  return movie
}

function moviePath(id) {
  if (!isNonEmptyString(id)) throw new TypeError('A non-empty movie ID is required.')
  return `/movies/${encodeURIComponent(id)}`
}

export async function getMovies({ signal, ...query } = {}) {
  // Only supported, nonblank filters reach the API; URLSearchParams preserves literal titles.
  const parameters = new URLSearchParams()
  for (const field of ['search', 'genre', 'releaseYear', 'status', 'minRating', 'sort']) {
    const value = query[field]
    if (value !== undefined && value !== null && String(value).trim() !== '') parameters.set(field, String(value).trim())
  }
  const suffix = parameters.size ? `?${parameters}` : ''
  const movies = await apiRequest(`/movies${suffix}`, { signal })
  if (!Array.isArray(movies)) throw invalidResponse()

  const ids = new Set()

  for (const movie of movies) {
    validateMovie(movie)
    if (ids.has(movie.id)) throw invalidResponse()
    ids.add(movie.id)
  }

  return movies
}

export async function getMovieById(id, { signal } = {}) {
  return validateMovie(await apiRequest(moviePath(id), { signal }))
}

export async function createMovie(movie, { signal } = {}) {
  return validateMovie(await apiRequest('/movies', { method: 'POST', body: movie, signal }))
}

export async function updateMovie(id, updates, { signal } = {}) {
  // PUT is partial: send only the supplied fields, including explicit nulls for clearing.
  return validateMovie(await apiRequest(moviePath(id), { method: 'PUT', body: updates, signal }))
}

export async function deleteMovie(id, { signal } = {}) {
  const result = await apiRequest(moviePath(id), { method: 'DELETE', signal })
  if (result?.success !== true || !isNonEmptyString(result.message)) throw invalidResponse()
  return result
}

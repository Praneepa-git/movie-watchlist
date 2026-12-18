import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, isRequestCancelled } from '../services/apiClient.js'
import { deleteMovie, getMovieById, getMovies, updateMovie } from '../services/movieService.js'
import { getStatistics } from '../services/statisticsService.js'
import MoviesContext from './MoviesContext.js'

function MoviesProvider({ children }) {
  // Complete collections and per-ID entities share confirmed mutations; filtered
  // results remain outside this cache so they cannot shrink dashboard totals.
  const [state, setState] = useState({ movies: [], status: 'idle', error: null })
  const [entities, setEntities] = useState(() => new Map())
  const [pendingIds, setPendingIds] = useState(() => new Set())
  const [mutationVersion, setMutationVersion] = useState(0)
  const [statistics, setStatistics] = useState({ data: null, status: 'idle', error: null })
  const statisticsRequestRef = useRef(null)
  const cacheRef = useRef(new Map())
  const revisionsRef = useRef(new Map())
  const locksRef = useRef(new Set())
  const requestRef = useRef(null)

  const loadStatistics = useCallback(async () => {
    // All consumers share one pending request; retries start only after it settles.
    if (statisticsRequestRef.current) return
    const controller = new AbortController()
    statisticsRequestRef.current = controller
    setStatistics({ data: null, status: 'loading', error: null })
    try {
      const data = await getStatistics({ signal: controller.signal })
      if (statisticsRequestRef.current === controller && !controller.signal.aborted) {
        setStatistics({ data, status: data.totalMovies ? 'success' : 'empty', error: null })
      }
    } catch (error) {
      if (statisticsRequestRef.current === controller && !isRequestCancelled(error, controller.signal)) {
        setStatistics({ data: null, status: 'error', error })
      }
    } finally {
      if (statisticsRequestRef.current === controller) statisticsRequestRef.current = null
    }
  }, [])

  const ensureStatistics = useCallback(() => {
    if (statistics.status === 'idle') loadStatistics()
  }, [statistics.status, loadStatistics])

  const cacheMovie = useCallback((id, movie) => {
    const next = new Map(cacheRef.current)
    next.set(id, movie)
    cacheRef.current = next
    setEntities(next)
  }, [])

  const loadMovies = useCallback(async () => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setState((previous) => ({ ...previous, status: 'loading', error: null }))
    try {
      const movies = await getMovies({ signal: controller.signal })
      if (requestRef.current === controller && !controller.signal.aborted) {
        const next = new Map(cacheRef.current)
        for (const movie of movies) next.set(movie.id, movie)
        cacheRef.current = next
        setEntities(next)
        setState({ movies, status: movies.length ? 'success' : 'empty', error: null })
      }
    } catch (error) {
      if (requestRef.current === controller && !isRequestCancelled(error, controller.signal)) {
        setState((previous) => ({ ...previous, status: 'error', error }))
      }
    } finally {
      if (requestRef.current === controller) requestRef.current = null
    }
  }, [])

  const ensureMovies = useCallback(() => {
    if (state.status === 'idle' && !requestRef.current) loadMovies()
  }, [state.status, loadMovies])

  const commitMovie = useCallback((movie, deleted = false) => {
    // A confirmed write invalidates even an in-flight snapshot. Reload lazily when
    // a statistics consumer is present, avoiding extra requests on collection pages.
    statisticsRequestRef.current?.abort()
    statisticsRequestRef.current = null
    setStatistics({ data: null, status: 'idle', error: null })
    setMutationVersion((version) => version + 1)
    const id = movie.id
    revisionsRef.current.set(id, (revisionsRef.current.get(id) ?? 0) + 1)
    cacheMovie(id, deleted ? null : movie)
    // Invalidate older collection snapshots before publishing confirmed mutations.
    requestRef.current?.abort()
    requestRef.current = null
    setState((previous) => {
      const exists = previous.movies.some((existing) => existing.id === id)
      const movies = deleted
        ? previous.movies.filter((existing) => existing.id !== id)
        : exists ? previous.movies.map((existing) => existing.id === id ? movie : existing) : [...previous.movies, movie]
      const complete = ['success', 'empty'].includes(previous.status)
      return { movies, status: complete ? (movies.length ? 'success' : 'empty') : 'idle', error: null }
    })
  }, [cacheMovie])

  const addCreatedMovie = useCallback((movie) => commitMovie(movie), [commitMovie])

  const readMovie = useCallback(async (id, { signal } = {}) => {
    const revision = revisionsRef.current.get(id) ?? 0
    let movie
    try {
      movie = await getMovieById(id, { signal })
    } catch (error) {
      if ((revisionsRef.current.get(id) ?? 0) === revision) throw error
      // A failed older read must not hide a mutation that has already succeeded.
    }
    signal?.throwIfAborted()
    // An individual GET can finish after an edit or deletion; return the confirmed newer value.
    if ((revisionsRef.current.get(id) ?? 0) !== revision) {
      const current = cacheRef.current.get(id)
      if (current === null) throw new ApiError('Movie not found', { status: 404 })
      return current
    }
    cacheMovie(id, movie)
    return movie
  }, [cacheMovie])

  const mutateMovie = useCallback(async (id, operation, deleted = false) => {
    if (locksRef.current.has(id)) throw new ApiError('This movie is already being updated. Please wait.', { code: 'BUSY' })
    locksRef.current.add(id)
    setPendingIds(new Set(locksRef.current))
    try {
      const result = await operation()
      commitMovie(deleted ? { id } : result, deleted)
      return result
    } finally {
      locksRef.current.delete(id)
      setPendingIds(new Set(locksRef.current))
    }
  }, [commitMovie])

  const saveMovie = useCallback((id, updates) => mutateMovie(id, () => updateMovie(id, updates)), [mutateMovie])
  const removeMovie = useCallback((id) => mutateMovie(id, () => deleteMovie(id), true), [mutateMovie])

  useEffect(() => () => {
    statisticsRequestRef.current?.abort()
    statisticsRequestRef.current = null
    requestRef.current?.abort()
    requestRef.current = null
  }, [])

  const value = useMemo(
    () => ({ ...state, statistics, loadStatistics, ensureStatistics, entities, pendingIds, mutationVersion, loadMovies, ensureMovies, addCreatedMovie, readMovie, saveMovie, removeMovie }),
    [state, statistics, loadStatistics, ensureStatistics, entities, pendingIds, mutationVersion, loadMovies, ensureMovies, addCreatedMovie, readMovie, saveMovie, removeMovie],
  )
  return <MoviesContext.Provider value={value}>{children}</MoviesContext.Provider>
}

export default MoviesProvider

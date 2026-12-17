import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isRequestCancelled } from '../services/apiClient.js'
import { getMovies } from '../services/movieService.js'
import MoviesContext from './MoviesContext.js'

function MoviesProvider({ children }) {
  const [state, setState] = useState({ movies: [], status: 'idle', error: null })
  const requestRef = useRef(null)

  const loadMovies = useCallback(async () => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setState((previous) => ({ ...previous, status: 'loading', error: null }))

    try {
      const movies = await getMovies({ signal: controller.signal })

      // Only the latest request may publish results, even if cancellation arrives late.
      if (requestRef.current === controller && !controller.signal.aborted) {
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
    // Load lazily and share an in-flight request across collection consumers.
    if (state.status === 'idle' && !requestRef.current) loadMovies()
  }, [state.status, loadMovies])

  const addCreatedMovie = useCallback((movie) => {
    // An older collection response must not overwrite a newly confirmed creation.
    requestRef.current?.abort()
    requestRef.current = null
    setState((previous) => ({
      movies: [...previous.movies.filter((existing) => existing.id !== movie.id), movie],
      // A partial/unknown collection still needs its first complete GET on All Movies.
      status: ['success', 'empty'].includes(previous.status) ? 'success' : 'idle',
      error: null,
    }))
  }, [])

  useEffect(() => () => {
    requestRef.current?.abort()
    requestRef.current = null
  }, [])

  const value = useMemo(
    () => ({ ...state, loadMovies, ensureMovies, addCreatedMovie }),
    [state, loadMovies, ensureMovies, addCreatedMovie],
  )

  return <MoviesContext.Provider value={value}>{children}</MoviesContext.Provider>
}

export default MoviesProvider

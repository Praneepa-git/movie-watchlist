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

  useEffect(() => () => {
    requestRef.current?.abort()
    requestRef.current = null
  }, [])

  const value = useMemo(
    () => ({ ...state, loadMovies, ensureMovies }),
    [state, loadMovies, ensureMovies],
  )

  return <MoviesContext.Provider value={value}>{children}</MoviesContext.Provider>
}

export default MoviesProvider

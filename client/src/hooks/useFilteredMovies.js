import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isRequestCancelled } from '../services/apiClient.js'
import { getMovies } from '../services/movieService.js'

function useFilteredMovies(query, mutationVersion, enabled) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ key: null, movies: [], status: 'loading', error: null })
  const previousSearch = useRef('')
  const key = useMemo(() => ({ query, mutationVersion, attempt, enabled }), [query, mutationVersion, attempt, enabled])
  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    if (!key.enabled) { previousSearch.current = ''; return }
    const controller = new AbortController()
    const searchChanged = previousSearch.current !== key.query.search
    previousSearch.current = key.query.search
    // Abort immediately when controls change; only title typing waits for the debounce.
    const timer = setTimeout(async () => {
      try {
        const movies = await getMovies({ ...key.query, signal: controller.signal })
        if (!controller.signal.aborted) setState({ key, movies, status: movies.length ? 'success' : 'empty', error: null })
      } catch (error) {
        if (!isRequestCancelled(error, controller.signal)) setState({ key, movies: [], status: 'error', error })
      }
    }, searchChanged && key.query.search ? 300 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [key])

  // Hide old results during debounce, retry and mutation invalidation, before effects run.
  if (state.key !== key) return { movies: [], status: 'loading', error: null, loadMovies: retry }
  return { ...state, loadMovies: retry }
}

export default useFilteredMovies

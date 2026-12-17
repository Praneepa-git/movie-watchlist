import { useCallback, useEffect, useMemo, useState } from 'react'
import { isRequestCancelled } from '../services/apiClient.js'
import useMovies from './useMovies.js'

function useMovie(id) {
  const { readMovie, entities } = useMovies({ autoLoad: false })
  const [attempt, setAttempt] = useState(0)
  const requestKey = useMemo(() => ({ id, attempt }), [id, attempt])
  const [state, setState] = useState({ requestKey: null, status: 'loading', movie: null, error: null })
  const retry = useCallback(() => setAttempt((previous) => previous + 1), [])

  useEffect(() => {
    const controller = new AbortController()

    async function loadMovie() {
      try {
        const movie = await readMovie(requestKey.id, { signal: controller.signal })
        if (!controller.signal.aborted) {
          setState({ requestKey, status: 'success', movie, error: null })
        }
      } catch (error) {
        if (!isRequestCancelled(error, controller.signal)) {
          setState({ requestKey, status: error.status === 404 ? 'not-found' : 'error', movie: null, error })
        }
      }
    }

    loadMovie()
    return () => controller.abort()
  }, [requestKey, readMovie])

  // A new request identity hides old data before effects run, even when returning to an earlier ID.
  if (state.requestKey !== requestKey) {
    return { status: 'loading', movie: null, error: null, retry }
  }

  if (entities.get(id) === null) return { status: 'not-found', movie: null, error: null, retry }
  return { status: state.status, movie: state.status === 'success' ? (entities.get(id) ?? state.movie) : null, error: state.error, retry }
}

export default useMovie

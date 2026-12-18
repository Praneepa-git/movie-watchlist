import { useContext, useEffect } from 'react'
import MoviesContext from '../context/MoviesContext.js'

function useMovies({ autoLoad = true } = {}) {
  // Action-only consumers opt out of collection reads, especially cards loaded by statistics.
  const context = useContext(MoviesContext)

  if (!context) throw new Error('useMovies must be used inside MoviesProvider.')

  const { ensureMovies } = context

  useEffect(() => {
    if (autoLoad) ensureMovies()
  }, [autoLoad, ensureMovies])

  return context
}

export default useMovies

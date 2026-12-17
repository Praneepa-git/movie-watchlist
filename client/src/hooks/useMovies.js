import { useContext, useEffect } from 'react'
import MoviesContext from '../context/MoviesContext.js'

function useMovies() {
  const context = useContext(MoviesContext)

  if (!context) throw new Error('useMovies must be used inside MoviesProvider.')

  const { ensureMovies } = context

  useEffect(() => {
    ensureMovies()
  }, [ensureMovies])

  return context
}

export default useMovies

import { useMemo, useState } from 'react'
import useMovies from '../hooks/useMovies.js'
import useFilteredMovies from '../hooks/useFilteredMovies.js'
import MovieCollection from './MovieCollection.jsx'
import MovieFilters from './MovieFilters.jsx'

const defaults = { search: '', genre: '', releaseYear: '', status: '', minRating: '', sort: '' }

function AllMoviesBrowser() {
  const complete = useMovies()
  const [controls, setControls] = useState(defaults)
  const { genre, releaseYear, status, minRating, sort } = controls
  const search = controls.search.trim()
  const query = useMemo(() => ({ search, genre, releaseYear, status, minRating, sort }), [search, genre, releaseYear, status, minRating, sort])
  const active = Object.values(query).some(Boolean)
  const ready = ['success', 'empty'].includes(complete.status)
  const enabled = active && ready && complete.movies.length > 0
  const filtered = useFilteredMovies(query, complete.mutationVersion, enabled)
  const clear = () => setControls(defaults)

  return (
    <div className="space-y-6">
      <MovieFilters query={controls} onChange={(name, value) => setControls((previous) => ({ ...previous, [name]: value }))} onClear={clear} movies={complete.movies} active={active} />
      <MovieCollection result={enabled ? filtered : null} filtered={enabled} onClear={clear} />
    </div>
  )
}

export default AllMoviesBrowser

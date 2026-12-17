import { Link } from 'react-router-dom'
import useMovies from '../hooks/useMovies.js'
import { selectMovies } from '../utils/movieCollections.js'
import MovieGrid from './MovieGrid.jsx'

const emptyMessages = {
  all: ['No movies yet', 'Start your collection by adding a movie.'],
  watchlist: ['Your watchlist is empty', 'Movies marked Planned or Watching will appear here.'],
  watched: ['No watched movies yet', 'Movies marked Watched will appear in your history.'],
  favorites: ['No favorites yet', 'Use a movie’s favorite button to add it here.'],
}

function MovieCollection({ collection = 'all', result = null, filtered = false, onClear }) {
  const complete = useMovies()
  const { movies, status, error, loadMovies } = result ?? complete
  const isLoading = status === 'idle' || status === 'loading'
  const ready = status === 'success' || status === 'empty'
  const selected = selectMovies(movies, collection)
  const [emptyHeading, emptyDescription] = emptyMessages[collection]

  return (
    <div className="space-y-4">
      <p role="status" className="text-text-secondary">
        {isLoading && 'Loading movies...'}
        {ready && (filtered ? `${selected.length} matching ${selected.length === 1 ? 'movie' : 'movies'}.` : `${selected.length} ${selected.length === 1 ? 'movie' : 'movies'} in ${collection === 'all' ? 'your collection' : collection === 'watched' ? 'watched history' : collection}.`)}
      </p>
      <div aria-busy={isLoading}>
        {isLoading && <p className="rounded-2xl border border-border bg-surface p-6 sm:p-8">Fetching your collection. Please wait.</p>}
        {status === 'error' && (
          <section aria-labelledby="collection-error-heading" className="space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
            <h2 id="collection-error-heading">Unable to load movies</h2>
            <p role="alert" className="break-words text-text-secondary">{error.message}</p>
            <button type="button" className="button-primary" onClick={loadMovies}>Try again</button>
          </section>
        )}
        {ready && selected.length === 0 && (
          <section aria-labelledby="collection-empty-heading" className="space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
            <h2 id="collection-empty-heading">{filtered ? 'No movies match your filters' : emptyHeading}</h2>
            <p className="text-text-secondary">{filtered ? 'Try a different title or clear your filters to see the full collection.' : emptyDescription}</p>
            {filtered ? <button type="button" onClick={onClear} className="button-primary">Clear filters</button> : <Link to={collection === 'all' ? '/movies/new' : '/movies'} className="button-primary">{collection === 'all' ? 'Add Movie' : 'Browse All Movies'}</Link>}
          </section>
        )}
        {ready && selected.length > 0 && <MovieGrid movies={selected} showHistory={collection === 'watched'} />}
      </div>
    </div>
  )
}

export default MovieCollection

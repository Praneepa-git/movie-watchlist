import { Link } from 'react-router-dom'
import useMovies from '../hooks/useMovies.js'

const statusLabels = {
  PLANNED: 'Planned',
  WATCHING: 'Watching',
  WATCHED: 'Watched',
}

function MovieCollection() {
  const { movies, status, error, loadMovies } = useMovies()
  const isLoading = status === 'idle' || status === 'loading'

  return (
    <div className="space-y-4">
      <p role="status" className="text-text-secondary">
        {isLoading && 'Loading movies…'}
        {status === 'success' && `${movies.length} ${movies.length === 1 ? 'movie' : 'movies'} in your collection.`}
        {status === 'empty' && 'Your collection is empty.'}
      </p>

      <div aria-busy={isLoading}>
        {isLoading && (
          <p className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
            Fetching your collection. Please wait.
          </p>
        )}

        {status === 'error' && (
          <section
            aria-labelledby="collection-error-heading"
            className="space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8"
          >
            <h2 id="collection-error-heading">Unable to load movies</h2>
            <p role="alert" className="break-words text-text-secondary">{error.message}</p>
            <button type="button" className="button-primary" onClick={loadMovies}>
              Try again
            </button>
          </section>
        )}

        {status === 'empty' && (
          <section
            aria-labelledby="collection-empty-heading"
            className="space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8"
          >
            <h2 id="collection-empty-heading">No movies yet</h2>
            <p className="text-text-secondary">Start your collection by adding a movie.</p>
            <Link to="/movies/new" className="button-primary">Add Movie</Link>
          </section>
        )}

        {status === 'success' && (
          <ul aria-label="Movies" className="divide-y divide-border rounded-2xl border border-border bg-surface">
            {movies.map((movie) => (
              <li key={movie.id} className="space-y-4 p-6 sm:p-8">
                <h2 className="text-xl">{movie.title}</h2>
                <dl className="grid gap-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-text-secondary">Release year</dt>
                    <dd>{movie.releaseYear}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-text-secondary">Genre</dt>
                    <dd className="break-words">{movie.genre}</dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Status</dt>
                    <dd>{statusLabels[movie.status]}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default MovieCollection

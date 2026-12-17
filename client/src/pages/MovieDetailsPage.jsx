import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import MovieDetails from '../components/MovieDetails.jsx'
import useMovie from '../hooks/useMovie.js'

function MovieDetailsPage() {
  const { id } = useParams()
  const { status, movie, error, retry } = useMovie(id)

  useEffect(() => {
    document.title = `${movie?.title ?? 'Movie Details'} | Movie Watchlist`
  }, [movie])

  return (
    <div className="space-y-6">
      <Link to="/movies" className="inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-text-secondary hover:text-text">
        <ArrowLeft aria-hidden="true" className="size-5 shrink-0" />
        Back to All Movies
      </Link>

      {status === 'loading' && (
        <div className="space-y-4">
          <h1>Movie Details</h1>
          <p role="status" className="text-text-secondary">Loading movie details...</p>
        </div>
      )}

      {status === 'error' && (
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <h1>Unable to load movie</h1>
          <p role="alert" className="text-text-secondary [overflow-wrap:anywhere]">{error.message}</p>
          <button type="button" className="button-primary" onClick={retry}>Try again</button>
        </section>
      )}

      {status === 'not-found' && (
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <h1>Movie not found</h1>
          <p role="status" className="text-text-secondary">
            This movie could not be found. Return to All Movies to choose another.
          </p>
        </section>
      )}

      {status === 'success' && <MovieDetails movie={movie} />}
    </div>
  )
}

export default MovieDetailsPage

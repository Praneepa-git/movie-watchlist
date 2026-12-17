import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import MovieDetails from '../components/MovieDetails.jsx'
import MovieActions from '../components/MovieActions.jsx'
import MovieRequestState from '../components/MovieRequestState.jsx'
import MovieStatusControl from '../components/MovieStatusControl.jsx'
import useMovie from '../hooks/useMovie.js'

function MovieDetailsPage() {
  const { id } = useParams()
  const location = useLocation()
  const { status, movie, error, retry } = useMovie(id)

  useEffect(() => {
    document.title = `${movie?.title ?? 'Movie Details'} | Movie Watchlist`
  }, [movie])

  return (
    <div className="space-y-6">
      <Link to="/movies" className="inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-text-secondary hover:text-text">
        <ArrowLeft aria-hidden="true" className="size-5 shrink-0" />Back to All Movies
      </Link>
      {typeof location.state?.successMessage === 'string' && <p role="status" className="rounded-xl border border-border bg-surface p-4">{location.state.successMessage}</p>}
      <MovieRequestState status={status} error={error} retry={retry} />
      {status === 'success' && <>
        <MovieDetails movie={movie} />
        <MovieActions key={movie.id} movie={movie} />
        <MovieStatusControl key={movie.id} movie={movie} />
      </>}
    </div>
  )
}

export default MovieDetailsPage

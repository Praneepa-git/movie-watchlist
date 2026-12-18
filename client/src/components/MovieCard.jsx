import { useId } from 'react'
import { Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatMovieDate, formatRating } from '../utils/movieDisplay.js'
import MoviePoster from './MoviePoster.jsx'
import MovieStatusBadge from './MovieStatusBadge.jsx'
import FavoriteButton from './FavoriteButton.jsx'

function MovieCard({ movie, showHistory = false }) {
  const titleId = useId()
  const metadataId = useId()

  return (
    <article className="flex h-full min-w-0 flex-col rounded-2xl border border-border bg-surface">
      <Link
        to={`/movies/${encodeURIComponent(movie.id)}`}
        aria-labelledby={titleId}
        aria-describedby={metadataId}
        className="group flex min-w-0 flex-1 flex-col rounded-t-2xl hover:bg-background focus-visible:-outline-offset-4"
      >
        <div className="overflow-hidden rounded-t-2xl">
          <MoviePoster posterUrl={movie.posterUrl} title={movie.title} />
        </div>

        <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
          <h2 id={titleId} className="line-clamp-2 text-base leading-snug group-hover:underline sm:text-lg">
            {movie.title}
          </h2>

          <div id={metadataId} className="flex flex-1 flex-col gap-3">
            <div className="space-y-1 text-sm text-text-secondary">
              <p><span className="sr-only">Release year: </span>{movie.releaseYear}</p>
              <p className="line-clamp-2 [overflow-wrap:anywhere]">
                <span className="sr-only">Genre: </span>{movie.genre}
              </p>
            </div>

            <div><MovieStatusBadge status={movie.status} /></div>

            <div className="mt-auto space-y-2 border-t border-border pt-4 text-sm">
              <p className="flex items-center gap-2">
                <Star aria-hidden="true" className="size-4 shrink-0 text-rating" />
                <span className="sr-only">Personal rating: </span>
                {formatRating(movie.rating)}
              </p>
              {showHistory && <div className="space-y-1 text-text-secondary">
                <p>Watched (UTC): {formatMovieDate(movie.watchedDate)}</p>
                <p>{typeof movie.review === 'string' && movie.review.trim() ? 'Review available' : 'No review yet'}</p>
              </div>}
            </div>
          </div>
        </div>
      </Link>
      <div className="border-t border-border p-3"><FavoriteButton movie={movie} /></div>
    </article>
  )
}

export default MovieCard

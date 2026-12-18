import { Heart, Star } from 'lucide-react'
import { formatDuration, formatMovieDate, formatOptionalText, formatRating } from '../utils/movieDisplay.js'
import MoviePoster from './MoviePoster.jsx'
import MovieStatusBadge from './MovieStatusBadge.jsx'

function MovieDate({ value }) {
  const formatted = formatMovieDate(value)
  return formatted === 'Not recorded' ? formatted : <time dateTime={value}>{formatted}</time>
}

function MovieDetails({ movie }) {
  const isFavorite = movie.isFavorite === true

  return (
    <article aria-labelledby="movie-title" className="grid min-w-0 items-start gap-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-48 overflow-hidden rounded-2xl border border-border sm:max-w-56 md:mx-0 md:max-w-full">
        <MoviePoster posterUrl={movie.posterUrl} title={movie.title} loading="eager" />
      </div>

      <div className="min-w-0 space-y-6 rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <MovieStatusBadge status={movie.status} />
            <span className={`inline-flex items-center gap-2 text-sm ${isFavorite ? 'text-rating' : 'text-text-secondary'}`}>
              <Heart aria-hidden="true" className="size-4 shrink-0" fill={isFavorite ? 'currentColor' : 'none'} />
              {isFavorite ? 'Favorite' : 'Not a favorite'}
            </span>
          </div>
          <h1 id="movie-title">{movie.title}</h1>
        </header>

        <dl className="grid min-w-0 gap-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-text-secondary">Release year</dt>
            <dd>{movie.releaseYear}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-text-secondary">Genre</dt>
            <dd className="[overflow-wrap:anywhere]">{movie.genre}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-text-secondary">Director</dt>
            <dd className="[overflow-wrap:anywhere]">{formatOptionalText(movie.director)}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">Duration</dt>
            <dd>{formatDuration(movie.duration)}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">Personal rating</dt>
            <dd className="flex items-center gap-2">
              <Star aria-hidden="true" className="size-4 shrink-0 text-rating" />
              {formatRating(movie.rating)}
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">Added date</dt>
            <dd><MovieDate value={movie.addedDate} /></dd>
          </div>
          <div>
            <dt className="text-text-secondary">Watched date</dt>
            <dd><MovieDate value={movie.watchedDate} /></dd>
          </div>
        </dl>
        <p className="text-xs text-text-secondary">Dates shown in UTC.</p>

        <section aria-labelledby="description-heading" className="space-y-3 border-t border-border pt-6">
          <h2 id="description-heading" className="text-xl">Description</h2>
          <p className="whitespace-pre-wrap text-text-secondary [overflow-wrap:anywhere]">
            {formatOptionalText(movie.description, 'No description provided.')}
          </p>
        </section>

        <section aria-labelledby="review-heading" className="space-y-3 border-t border-border pt-6">
          <h2 id="review-heading" className="text-xl">Personal review</h2>
          <p className="whitespace-pre-wrap text-text-secondary [overflow-wrap:anywhere]">
            {formatOptionalText(movie.review, 'No review yet.')}
          </p>
        </section>
      </div>
    </article>
  )
}

export default MovieDetails

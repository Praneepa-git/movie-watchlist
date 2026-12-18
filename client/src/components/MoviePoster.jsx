import { useState } from 'react'
import { Film } from 'lucide-react'
import { getPosterSource } from '../utils/movieDisplay.js'

function PosterImage({ source, title, loading }) {
  // Failed hosts get a local fallback; no proxy or external movie API is needed.
  const [hasFailed, setHasFailed] = useState(false)

  return (
    <div className="relative aspect-[2/3] w-full overflow-hidden bg-background">
      {source && !hasFailed ? (
        <img
          src={source}
          alt={`Poster for ${title}`}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setHasFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label={`Poster unavailable for ${title}`}
          className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-text-secondary"
        >
          <Film aria-hidden="true" className="size-8 shrink-0" strokeWidth={1.5} />
          <span aria-hidden="true" className="text-sm">Poster unavailable</span>
        </div>
      )}
    </div>
  )
}

function MoviePoster({ posterUrl, title, loading = 'lazy' }) {
  const source = getPosterSource(posterUrl)

  // A new URL gets a fresh image attempt even if the previous poster failed to load.
  return <PosterImage key={source} source={source} title={title} loading={loading} />
}

export default MoviePoster

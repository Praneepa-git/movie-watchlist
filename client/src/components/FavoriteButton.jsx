import { useRef, useState } from 'react'
import { Heart } from 'lucide-react'
import useMovies from '../hooks/useMovies.js'

function FavoriteButton({ movie }) {
  const { saveMovie, pendingIds } = useMovies({ autoLoad: false })
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const lock = useRef(false)
  const favorite = movie.isFavorite === true

  async function toggleFavorite() {
    if (lock.current || pendingIds.has(movie.id)) return
    lock.current = true
    setError('')
    setFeedback('')
    try {
      await saveMovie(movie.id, { isFavorite: !favorite })
      setFeedback(favorite ? 'Removed from favorites.' : 'Added to favorites.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      lock.current = false
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-pressed={favorite}
        aria-label={`${favorite ? 'Remove from favorites' : 'Add to favorites'}: ${movie.title}`}
        disabled={pendingIds.has(movie.id)}
        onClick={toggleFavorite}
        className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-xs font-semibold disabled:cursor-wait sm:text-sm ${favorite ? 'text-rating' : 'text-text-secondary'} hover:bg-background`}
      >
        <Heart aria-hidden="true" className="size-4 shrink-0" fill={favorite ? 'currentColor' : 'none'} />
        {favorite ? 'Favorite' : 'Add to favorites'}
      </button>
      {error && <p role="alert" className="text-sm text-rating [overflow-wrap:anywhere]">{error}</p>}
      <span role="status" className="sr-only">{feedback}</span>
    </div>
  )
}

export default FavoriteButton

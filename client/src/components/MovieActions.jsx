import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Pencil, Trash2 } from 'lucide-react'
import useMovies from '../hooks/useMovies.js'
import ConfirmationDialog from './ConfirmationDialog.jsx'
import FavoriteButton from './FavoriteButton.jsx'

function MovieActions({ movie }) {
  const { removeMovie, pendingIds } = useMovies({ autoLoad: false })
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)

  async function confirmDelete() {
    if (lock.current || pendingIds.has(movie.id)) return
    lock.current = true
    setError('')
    try {
      await removeMovie(movie.id)
      navigate('/movies', { replace: true, state: { successMessage: `${movie.title} was deleted.` } })
    } catch (failure) {
      setError(failure.message)
    } finally {
      lock.current = false
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <Link to={`/movies/${encodeURIComponent(movie.id)}/edit`} className="button-primary gap-2"><Pencil aria-hidden="true" className="size-4" />Edit Movie</Link>
        <FavoriteButton movie={movie} />
        <button type="button" disabled={pendingIds.has(movie.id)} onClick={() => { setError(''); setConfirming(true) }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 py-3 font-semibold hover:bg-surface disabled:cursor-wait"><Trash2 aria-hidden="true" className="size-4" />Delete Movie</button>
      </div>
      {confirming && <ConfirmationDialog title="Delete movie?" confirmLabel="Confirm Delete" pending={pendingIds.has(movie.id)} error={error} onCancel={() => setConfirming(false)} onConfirm={confirmDelete}>
        Delete “{movie.title}”? This permanently removes its saved information, rating and review.
      </ConfirmationDialog>}
    </div>
  )
}

export default MovieActions

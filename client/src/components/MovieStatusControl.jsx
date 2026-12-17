import { useRef, useState } from 'react'
import useMovies from '../hooks/useMovies.js'
import { createMovieFormValues, validateMovieForm } from '../utils/movieFormValidation.js'
import { todayDate } from '../utils/movieCollections.js'

function MovieStatusControl({ movie }) {
  const { saveMovie, pendingIds } = useMovies({ autoLoad: false })
  const [status, setStatus] = useState(movie.status)
  const [date, setDate] = useState(() => createMovieFormValues(movie).watchedDate)
  const [today] = useState(todayDate)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const lock = useRef(false)
  const needsDate = status === 'WATCHED' && movie.status !== 'WATCHED' && !movie.watchedDate

  function changeStatus(event) {
    const next = event.target.value
    setStatus(next)
    setError('')
    setFeedback('')
    if (next === 'WATCHED' && !movie.watchedDate && !date) setDate(today)
  }

  async function save(event) {
    event.preventDefault()
    if (lock.current || pendingIds.has(movie.id)) return
    if (event.currentTarget.elements.namedItem('watchedDate').validity.badInput) {
      setError('Enter a valid watched date.')
      return
    }
    const values = { ...createMovieFormValues(movie), status, watchedDate: date }
    const result = validateMovieForm(values, undefined, movie)
    const message = Object.values(result.errors)[0] || (needsDate && !date ? 'Confirm a watched date before marking this movie Watched.' : '')
    setError(message)
    setFeedback('')
    if (message) return
    if (!Object.keys(result.payload).length) { setFeedback('No changes to save.'); return }
    lock.current = true
    try {
      await saveMovie(movie.id, result.payload)
      setFeedback('Viewing information updated.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      lock.current = false
    }
  }

  return (
    <form onSubmit={save} noValidate className="space-y-4 rounded-2xl border border-border bg-surface p-6">
      <h2 className="text-xl">Update viewing status</h2>
      <fieldset disabled={pendingIds.has(movie.id)} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="quick-status" className="block text-sm font-semibold">Viewing status</label>
          <select id="quick-status" name="status" value={status} onChange={changeStatus} className="form-control">
            <option value="PLANNED">Planned</option><option value="WATCHING">Watching</option><option value="WATCHED">Watched</option>
          </select>
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor="quick-watched-date" className="block text-sm font-semibold">Watched date</label>
          <input id="quick-watched-date" name="watchedDate" type="date" value={date} onChange={(event) => { setDate(event.target.value); setError('') }} aria-describedby="quick-date-help" aria-invalid={error ? true : undefined} className="form-control" />
        </div>
        <p id="quick-date-help" className="text-sm text-text-secondary sm:col-span-2">{needsDate ? 'Confirm today’s date below, or choose another date before saving.' : 'Existing dates are preserved. Change or clear the date explicitly to update it.'}</p>
      </fieldset>
      {error && <p role="alert" className="text-sm text-rating">{error}</p>}
      <p role="status" className="text-sm text-text-secondary">{feedback}</p>
      <button type="submit" disabled={pendingIds.has(movie.id)} className="button-primary disabled:cursor-wait">{pendingIds.has(movie.id) ? 'Saving...' : 'Save viewing status'}</button>
    </form>
  )
}

export default MovieStatusControl

import { useEffect, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import MovieForm from '../components/MovieForm.jsx'
import MovieRequestState from '../components/MovieRequestState.jsx'
import useMovie from '../hooks/useMovie.js'
import useMovies from '../hooks/useMovies.js'
import AddMoviePage from './AddMoviePage.jsx'

function EditMovie({ id }) {
  const { status, movie, error, retry } = useMovie(id)
  const { saveMovie } = useMovies({ autoLoad: false })
  const navigate = useNavigate()
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function saveChanges(updates) {
    const updated = await saveMovie(id, updates)
    if (mounted.current) navigate(`/movies/${encodeURIComponent(id)}`, { replace: true, state: { successMessage: `${updated.title} was updated.` } })
  }

  return (
    <div className="space-y-6">
      <Link to="/movies" className="inline-flex min-h-11 items-center rounded-sm text-text-secondary underline underline-offset-4">Back to All Movies</Link>
      <MovieRequestState status={status} error={error} retry={retry} title="Edit Movie" />
      {status === 'success' && <>
        <header className="space-y-3"><h1>Edit Movie</h1><p className="text-text-secondary [overflow-wrap:anywhere]">Update {movie.title}.</p></header>
        <MovieForm initialValues={movie} mode="edit" submitLabel="Save changes" onSubmit={saveChanges} onCancel={() => navigate(`/movies/${encodeURIComponent(id)}`)} />
      </>}
    </div>
  )
}

function MovieEditorPage({ mode }) {
  const { id } = useParams()
  return mode === 'edit' ? <EditMovie key={id} id={id} /> : <AddMoviePage />
}

export default MovieEditorPage

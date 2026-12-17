import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import MovieForm from '../components/MovieForm.jsx'
import useMovies from '../hooks/useMovies.js'
import { createMovie } from '../services/movieService.js'

function AddMoviePage() {
  const navigate = useNavigate()
  const { addCreatedMovie } = useMovies({ autoLoad: false })
  const isMounted = useRef(false)

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  async function handleCreate(payload) {
    const movie = await createMovie(payload)
    // Publish confirmed creations even if the user navigated away while POST was pending.
    addCreatedMovie(movie)
    if (isMounted.current) {
      navigate('/movies', { replace: true, state: { createdMovieTitle: movie.title } })
    }
  }

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1>Add Movie</h1>
        <p className="max-w-2xl text-text-secondary">Add a movie and keep your viewing notes in one place.</p>
      </header>
      <MovieForm onSubmit={handleCreate} onCancel={() => navigate('/movies')} />
    </div>
  )
}

export default AddMoviePage

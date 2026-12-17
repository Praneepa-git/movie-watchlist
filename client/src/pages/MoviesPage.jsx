import { CircleCheck } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import MovieCollection from '../components/MovieCollection.jsx'
import AllMoviesBrowser from '../components/AllMoviesBrowser.jsx'

const collections = {
  all: { title: 'All Movies', description: 'Browse your entire movie collection.' },
  watchlist: { title: 'Watchlist', description: 'Movies you plan to watch or are currently watching.' },
  watched: { title: 'Watched', description: 'Your watched history, with the most recent watched dates first.' },
  favorites: { title: 'Favorites', description: 'Your favorite movies, regardless of viewing status.' },
}

function MoviesPage({ collection }) {
  const location = useLocation()
  const { title, description } = collections[collection]
  const message = typeof location.state?.successMessage === 'string'
    ? location.state.successMessage
    : typeof location.state?.createdMovieTitle === 'string' ? `${location.state.createdMovieTitle} was added to your collection.` : ''

  return (
    <div className="space-y-8">
      <header className="space-y-3"><h1>{title}</h1><p className="max-w-2xl text-text-secondary">{description}</p></header>
      {message && <p role="status" className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 [overflow-wrap:anywhere]">
        <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-rating" /><span>{message}</span>
      </p>}
      {collection === 'all' ? <AllMoviesBrowser /> : <MovieCollection collection={collection} />}
    </div>
  )
}

export default MoviesPage

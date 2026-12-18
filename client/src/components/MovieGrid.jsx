import MovieCard from './MovieCard.jsx'

function MovieGrid({ movies, showHistory = false }) {
  return (
    <ul aria-label="Movies" className="movie-grid">
      {movies.map((movie) => (
        <li key={movie.id} className="w-full min-w-0 max-w-60">
          <MovieCard movie={movie} showHistory={showHistory} />
        </li>
      ))}
    </ul>
  )
}

export default MovieGrid

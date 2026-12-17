import MovieCard from './MovieCard.jsx'

function MovieGrid({ movies, showHistory = false }) {
  return (
    <ul aria-label="Movies" className="grid min-w-0 grid-cols-1 gap-6 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
      {movies.map((movie) => (
        <li key={movie.id} className="min-w-0">
          <MovieCard movie={movie} showHistory={showHistory} />
        </li>
      ))}
    </ul>
  )
}

export default MovieGrid

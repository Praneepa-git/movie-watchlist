export function selectMovies(movies, collection = 'all') {
  if (collection === 'watchlist') return movies.filter((movie) => ['PLANNED', 'WATCHING'].includes(movie.status))
  if (collection === 'favorites') return movies.filter((movie) => movie.isFavorite === true)
  if (collection === 'watched') {
    const dateValue = (movie) => {
      const value = typeof movie.watchedDate === 'string' ? Date.parse(movie.watchedDate) : NaN
      return Number.isFinite(value) ? value : -Infinity
    }
    return movies.filter((movie) => movie.status === 'WATCHED').sort((a, b) => (dateValue(b) - dateValue(a)) || 0)
  }
  return movies
}

export function todayDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

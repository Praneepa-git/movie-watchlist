import { Search, X } from 'lucide-react'

const sorts = [
  ['added_desc', 'Recently added'], ['added_asc', 'Oldest added'],
  ['title_asc', 'Title A–Z'], ['title_desc', 'Title Z–A'],
  ['year_desc', 'Release year: newest first'], ['year_asc', 'Release year: oldest first'],
  ['rating_desc', 'Rating: highest first'], ['rating_asc', 'Rating: lowest first'],
]

function MovieFilters({ query, onChange, onClear, movies, active }) {
  const genresByName = new Map()
  for (const movie of movies) genresByName.set(movie.genre.toLowerCase(), movie.genre)
  const genres = [...genresByName.values()].sort((a, b) => a.localeCompare(b, 'en'))
  const years = [...new Set(movies.map((movie) => movie.releaseYear))].sort((a, b) => b - a)

  function field(name) {
    return { id: `filter-${name}`, name, value: query[name], onChange: (event) => onChange(name, event.target.value), className: 'form-control' }
  }

  return (
    <section aria-label="Search, filter and sort movies" className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="space-y-2">
        <label htmlFor="filter-search" className="block text-sm font-semibold">Search movie titles</label>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-5 text-text-secondary" />
          <input {...field('search')} type="search" autoComplete="off" className="form-control pl-10" placeholder="Search by title" />
        </div>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="min-w-0 space-y-2">
          <label htmlFor="filter-genre" className="block text-sm font-semibold">Genre</label>
          <select {...field('genre')}><option value="">All genres</option>{genres.map((genre) => <option key={genre.toLowerCase()} value={genre}>{genre}</option>)}</select>
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor="filter-releaseYear" className="block text-sm font-semibold">Release year</label>
          <select {...field('releaseYear')}><option value="">All years</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select>
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor="filter-status" className="block text-sm font-semibold">Viewing status</label>
          <select {...field('status')}><option value="">All statuses</option><option value="PLANNED">Planned</option><option value="WATCHING">Watching</option><option value="WATCHED">Watched</option></select>
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor="filter-minRating" className="block text-sm font-semibold">Minimum personal rating</label>
          <select {...field('minRating')}><option value="">Any rating</option>{Array.from({ length: 10 }, (_, index) => index + 1).map((rating) => <option key={rating} value={rating}>{rating} or higher</option>)}</select>
        </div>
        <div className="min-w-0 space-y-2 sm:col-span-2 xl:col-span-1">
          <label htmlFor="filter-sort" className="block text-sm font-semibold">Sort movies</label>
          <select {...field('sort')}><option value="">Default order</option>{sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        </div>
      </div>
      <button type="button" onClick={onClear} disabled={!active} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 py-2 font-semibold hover:bg-background disabled:cursor-default disabled:opacity-60"><X aria-hidden="true" className="size-4" />Clear filters</button>
    </section>
  )
}

export default MovieFilters

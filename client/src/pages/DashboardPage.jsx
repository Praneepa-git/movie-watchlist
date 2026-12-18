import { Link } from 'react-router-dom'
import useStatistics from '../hooks/useStatistics.js'
import MovieGrid from '../components/MovieGrid.jsx'
import StatisticsState from '../components/StatisticsState.jsx'
import { CompletionProgress, SummaryCard } from '../components/StatisticsSummary.jsx'
import { averageRatingText, formatCount } from '../utils/statisticsDisplay.js'

function DashboardPage() {
  const result = useStatistics()
  const { data } = result
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1>Dashboard</h1>
        <p className="text-text-secondary">An overview of your entire movie collection.</p>
        <nav aria-label="Dashboard shortcuts" className="flex flex-wrap gap-3">
          <Link className="button-primary" to="/movies/new">Add Movie</Link>
          {[['/movies', 'All Movies'], ['/watchlist', 'Watchlist'], ['/statistics', 'Statistics']].map(([to, label]) => <Link key={to} to={to} className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 py-2 hover:bg-surface">{label}</Link>)}
        </nav>
      </header>
      <StatisticsState {...result} />
      {data && <>
        <section aria-label="Collection summary" className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          <SummaryCard label="Total Movies" value={data.totalMovies} to="/movies" />
          <SummaryCard label="Watchlist" value={data.watchlistCount} detail={`${data.plannedMovies} planned · ${data.watchingMovies} watching`} to="/watchlist" />
          <SummaryCard label="Watched Movies" value={data.watchedMovies} to="/watched" />
          <SummaryCard label="Favorites" value={data.favoriteMovies} to="/favorites" />
          <SummaryCard label="Average Rating" value={averageRatingText(data)} detail={formatCount(data.ratedMovies, 'rated movie')} accent />
        </section>
        <CompletionProgress data={data} />
        {data.recentlyAddedMovies.length > 0 && <section aria-labelledby="recent-heading" className="space-y-4">
          <h2 id="recent-heading">Recently added</h2>
          <MovieGrid movies={data.recentlyAddedMovies} />
        </section>}
      </>}
    </div>
  )
}

export default DashboardPage

import { lazy, Suspense } from 'react'
import useStatistics from '../hooks/useStatistics.js'
import StatisticsState from '../components/StatisticsState.jsx'
import { CompletionProgress, SummaryCard } from '../components/StatisticsSummary.jsx'
import { averageRatingText, formatCount, watchedTimeText } from '../utils/statisticsDisplay.js'

// Load the chart library only when the statistics page needs visualizations.
const StatisticsCharts = lazy(() => import('../components/StatisticsCharts.jsx'))

function StatisticsPage() {
  const result = useStatistics()
  const { data } = result
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1>Statistics</h1>
        <p className="text-text-secondary">Explore your viewing habits across your entire movie collection.</p>
      </header>
      <StatisticsState {...result} />
      {data && <>
        <section aria-label="Viewing summary" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SummaryCard label="Total watched time" value={watchedTimeText(data.totalWatchedDuration)} detail={`${formatCount(data.totalWatchedDuration, 'minute')} recorded`} />
          <SummaryCard label="Average rating" value={averageRatingText(data)} detail={`${formatCount(data.ratedMovies, 'rated movie')}, across all viewing statuses`} accent />
          <SummaryCard label="Watch completion" value={`${data.completionPercentage.toFixed(1)}%`} detail={`${data.watchedMovies} of ${formatCount(data.totalMovies)} watched`} />
        </section>
        <CompletionProgress data={data} />
        <Suspense fallback={<p role="status">Loading charts...</p>}>
          <StatisticsCharts data={data} />
        </Suspense>
      </>}
    </div>
  )
}

export default StatisticsPage

import { useId } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const statusLabels = { PLANNED: 'Planned', WATCHING: 'Currently watching', WATCHED: 'Watched' }
const colors = ['#FACC15', '#93C5FD', '#E50914']
const tooltipStyle = { backgroundColor: '#101827', border: '1px solid #718096', borderRadius: 8, color: '#F9FAFB', overflowWrap: 'anywhere', maxWidth: 260 }
const axisStyle = { fill: '#B8C4D6', fontSize: 12 }
const shorten = value => value.length > 16 ? `${value.slice(0, 15)}…` : value

function ChartPanel({ title, children, summary, className = '' }) {
  const id = useId()
  return <section aria-labelledby={id} className={`min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-6 ${className}`}>
    <h2 id={id} className="text-xl">{title}</h2>
    {children}
    {summary}
  </section>
}

function StatisticsCharts({ data }) {
  const statuses = data.statusDistribution.map((entry, index) => ({ ...entry, name: statusLabels[entry.status], fill: colors[index] }))
  const hasStatuses = statuses.some(entry => entry.count > 0)
  const hasGenres = data.genreDistribution.some(entry => entry.count > 0)
  const hasActivity = data.monthlyActivity.some(entry => entry.count > 0)
  const monthly = data.monthlyActivity.map(entry => ({
    ...entry,
    label: new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${entry.month}-01T00:00:00Z`)),
  }))

  return <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-2">
    <ChartPanel title="Viewing status distribution" summary={<ul aria-label="Viewing status counts" className="space-y-1 text-sm text-text-secondary">
      {statuses.map(entry => <li key={entry.status}>{entry.name}: {entry.count} movies</li>)}
    </ul>}>
      {hasStatuses ? <div className="h-72 min-w-0" aria-label="Viewing status chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart accessibilityLayer>
            <Pie data={statuses} dataKey="count" nameKey="name" innerRadius="45%" outerRadius="75%" isAnimationActive={false} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#F9FAFB' }} formatter={value => [value, 'Movies']} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div> : <p className="text-text-secondary">No viewing status data available.</p>}
    </ChartPanel>
    <ChartPanel title="Genre distribution" summary={<ul aria-label="Genre counts" className="space-y-1 text-sm text-text-secondary [overflow-wrap:anywhere]">
      {data.genreDistribution.map(entry => <li key={entry.genre}>{entry.genre}: {entry.count} movies</li>)}
    </ul>}>
      {hasGenres ? <div className="min-w-0" style={{ height: Math.max(280, data.genreDistribution.length * 38) }} aria-label="Genre distribution chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart data={data.genreDistribution} layout="vertical" margin={{ left: 0, right: 16 }} accessibilityLayer>
            <CartesianGrid stroke="#718096" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={axisStyle} />
            <YAxis type="category" dataKey="genre" width={110} tick={axisStyle} tickFormatter={shorten} interval={0} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#F9FAFB' }} cursor={{ fill: '#101827' }} />
            <Legend />
            <Bar dataKey="count" name="Movies" fill="#FACC15" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div> : <p className="text-text-secondary">No genre data available.</p>}
    </ChartPanel>
    <ChartPanel title="Monthly viewing activity" className="xl:col-span-2" summary={<>
      <p className="text-sm text-text-secondary">Latest six calendar months (UTC). Only watched movies with a valid watched date are included.</p>
      {!hasActivity && <p className="text-text-secondary">No viewing activity recorded in these months.</p>}
      <ul aria-label="Monthly viewing counts" className="grid grid-cols-2 gap-2 text-sm text-text-secondary sm:grid-cols-3">
        {monthly.map(entry => <li key={entry.month}>{entry.label}: {entry.count} movies</li>)}
      </ul>
    </>}>
      <div className="h-72 min-w-0" aria-label="Monthly viewing activity chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart data={monthly} margin={{ left: -20, right: 8 }} accessibilityLayer>
            <CartesianGrid stroke="#718096" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={axisStyle} tickFormatter={value => value.slice(5)} interval={0} label={{ value: 'Month (UTC)', position: 'insideBottom', offset: -4, fill: '#B8C4D6' }} height={50} />
            <YAxis allowDecimals={false} tick={axisStyle} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#F9FAFB' }} labelFormatter={value => monthly.find(entry => entry.month === value)?.label ?? value} cursor={{ fill: '#101827' }} />
            <Legend />
            <Bar dataKey="count" name="Watched movies" fill="#E50914" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartPanel>
  </div>
}

export default StatisticsCharts

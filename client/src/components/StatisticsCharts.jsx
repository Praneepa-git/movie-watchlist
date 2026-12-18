import { useId } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCount, genreLabel } from '../utils/statisticsDisplay.js'

const statusLabels = { PLANNED: 'Planned', WATCHING: 'Currently watching', WATCHED: 'Watched' }
const colors = ['#FACC15', '#93C5FD', '#E50914']
const tooltipStyle = { backgroundColor: '#101827', border: '1px solid #718096', borderRadius: 8, color: '#F9FAFB', overflowWrap: 'anywhere', maxWidth: 260 }
const axisStyle = { fill: '#B8C4D6', fontSize: 12 }
const shorten = value => value.length > 16 ? `${value.slice(0, 15)}…` : value
const legendLabel = value => <span className="text-text">{value}</span>

function MonthTick({ x, y, payload }) {
  const date = new Date(`${payload.value}-01T00:00:00Z`)
  const month = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(date)
  // Two short lines preserve the year boundary without crowding six ticks on mobile.
  return <text x={x} y={y} textAnchor="middle" fill="#B8C4D6" fontSize={11}>
    <tspan x={x} dy="12">{month}</tspan>
    <tspan x={x} dy="14">{date.getUTCFullYear()}</tspan>
  </text>
}

function ChartPanel({ title, children, summary, className = '' }) {
  const id = useId()
  return <section aria-labelledby={id} className={`min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-6 ${className}`}>
    <h2 id={id} className="text-xl">{title}</h2>
    {children}
    {summary}
  </section>
}

function StatisticsCharts({ data }) {
  // Format labels on copies so readable titles never change backend aggregation keys.
  const genres = data.genreDistribution.map(entry => ({ ...entry, label: genreLabel(entry.genre) }))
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
      {statuses.map(entry => <li key={entry.status}>{entry.name}: {formatCount(entry.count)}</li>)}
    </ul>}>
      {hasStatuses ? <div className="h-72 min-w-0" aria-label="Viewing status chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 288 }}>
          <PieChart accessibilityLayer>
            <Pie data={statuses} dataKey="count" nameKey="name" innerRadius="45%" outerRadius="75%" stroke="#F9FAFB" isAnimationActive={false} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#F9FAFB' }} formatter={value => [value, 'Movies']} />
            <Legend wrapperStyle={{ fontSize: 12 }} formatter={legendLabel} />
          </PieChart>
        </ResponsiveContainer>
      </div> : <p className="text-text-secondary">No viewing status data available.</p>}
    </ChartPanel>
    <ChartPanel title="Genre distribution" summary={<ul aria-label="Genre counts" className="space-y-1 text-sm text-text-secondary [overflow-wrap:anywhere]">
      {genres.map(entry => <li key={entry.genre}>{entry.label}: {formatCount(entry.count)}</li>)}
    </ul>}>
      {hasGenres ? <div className="min-w-0" style={{ height: Math.max(280, data.genreDistribution.length * 38) }} aria-label="Genre distribution chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: Math.max(280, genres.length * 38) }}>
          <BarChart data={genres} layout="vertical" margin={{ left: 0, right: 16 }} accessibilityLayer>
            <CartesianGrid stroke="#718096" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={axisStyle} />
            <YAxis type="category" dataKey="label" width={110} tick={axisStyle} tickFormatter={shorten} interval={0} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#F9FAFB' }} cursor={{ fill: '#101827' }} />
            <Legend formatter={legendLabel} />
            <Bar dataKey="count" name="Movies" fill="#FACC15" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div> : <p className="text-text-secondary">No genre data available.</p>}
    </ChartPanel>
    <ChartPanel title="Monthly viewing activity" className="xl:col-span-2" summary={<>
      <p className="text-sm text-text-secondary">Latest six calendar months (UTC). Only watched movies with a valid watched date are included.</p>
      {!hasActivity && <p className="text-text-secondary">No viewing activity recorded in these months.</p>}
      <ul aria-label="Monthly viewing counts" className="grid grid-cols-2 gap-2 text-sm text-text-secondary sm:grid-cols-3">
        {monthly.map(entry => <li key={entry.month}>{entry.label}: {formatCount(entry.count)}</li>)}
      </ul>
    </>}>
      <div className="h-72 min-w-0" aria-label="Monthly viewing activity chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 288 }}>
          <BarChart data={monthly} margin={{ left: -20, right: 8 }} accessibilityLayer>
            <CartesianGrid stroke="#718096" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={<MonthTick />} interval={0} height={44} />
            <YAxis allowDecimals={false} tick={axisStyle} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#F9FAFB' }} labelFormatter={value => monthly.find(entry => entry.month === value)?.label ?? value} cursor={{ fill: '#101827' }} />
            <Legend formatter={legendLabel} />
            <Bar dataKey="count" name="Watched movies" fill="#E50914" stroke="#F9FAFB" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartPanel>
  </div>
}

export default StatisticsCharts

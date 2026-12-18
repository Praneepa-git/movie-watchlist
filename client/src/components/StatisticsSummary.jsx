import { Link } from 'react-router-dom'

export function SummaryCard({ label, value, detail, to, accent = false }) {
  const content = <>
    <p className="text-sm text-text-secondary">{label}</p>
    <p className={`break-words text-2xl font-bold ${accent ? 'text-rating' : ''}`}>{value}</p>
    {detail && <p className="text-sm text-text-secondary">{detail}</p>}
  </>
  const className = 'block min-w-0 space-y-2 rounded-2xl border border-border bg-surface p-5'
  return to ? <Link to={to} className={`${className} hover:border-rating`}>{content}</Link> : <div className={className}>{content}</div>
}

export function CompletionProgress({ data }) {
  return <section aria-labelledby="completion-heading" className="space-y-3 rounded-2xl border border-border bg-surface p-6">
    <h2 id="completion-heading" className="text-xl">Watch completion</h2>
    <p>{data.completionPercentage.toFixed(1)}% complete &middot; {data.watchedMovies} of {data.totalMovies} movies watched</p>
    <progress aria-label="Watch completion" max="100" value={data.completionPercentage} className="h-3 w-full accent-primary" />
    <p className="text-sm text-text-secondary">{data.plannedMovies} planned &middot; {data.watchingMovies} currently watching</p>
  </section>
}


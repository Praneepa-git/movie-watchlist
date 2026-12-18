import { Link } from 'react-router-dom'

function StatisticsState({ status, error, retry }) {
  if (status === 'idle' || status === 'loading') {
    return <p role="status" aria-busy="true" className="rounded-2xl border border-border bg-surface p-6">Loading statistics...</p>
  }
  if (status === 'error') {
    return <section className="space-y-4 rounded-2xl border border-border bg-surface p-6">
      <h2>Unable to load statistics</h2>
      <p role="alert" className="text-text-secondary [overflow-wrap:anywhere]">{error.message}</p>
      <button type="button" className="button-primary" onClick={retry}>Try again</button>
    </section>
  }
  if (status === 'empty') {
    return <section className="space-y-4 rounded-2xl border border-border bg-surface p-6">
      <h2>No movies yet</h2>
      <p className="text-text-secondary">Add your first movie to start exploring your collection and viewing habits.</p>
      <Link className="button-primary" to="/movies/new">Add Movie</Link>
    </section>
  }
  return null
}

export default StatisticsState

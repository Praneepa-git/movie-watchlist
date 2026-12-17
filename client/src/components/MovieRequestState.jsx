function MovieRequestState({ status, error, retry, title = 'Movie Details' }) {
  if (status === 'success') return null
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h1>{status === 'loading' ? title : status === 'not-found' ? 'Movie not found' : 'Unable to load movie'}</h1>
      {status === 'loading' && <p role="status" className="text-text-secondary">Loading movie details...</p>}
      {status === 'not-found' && <p role="status" className="text-text-secondary">This movie could not be found. Return to All Movies to choose another.</p>}
      {status === 'error' && <>
        <p role="alert" className="text-text-secondary [overflow-wrap:anywhere]">{error.message}</p>
        <button type="button" className="button-primary" onClick={retry}>Try again</button>
      </>}
    </section>
  )
}

export default MovieRequestState

function PagePlaceholder({ title, description, children }) {
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1>{title}</h1>
        <p className="max-w-2xl text-text-secondary">{description}</p>
      </header>

      <section
        aria-labelledby="placeholder-heading"
        className="space-y-3 rounded-2xl border border-border bg-surface p-6 sm:p-8"
      >
        <h2 id="placeholder-heading">Temporary page</h2>
        <p className="max-w-2xl text-text-secondary">{children}</p>
      </section>
    </div>
  )
}

export default PagePlaceholder

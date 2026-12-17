import { Bookmark, CircleCheck, Clock3 } from 'lucide-react'

const statuses = {
  PLANNED: { label: 'Planned', icon: Bookmark },
  WATCHING: { label: 'Watching', icon: Clock3 },
  WATCHED: { label: 'Watched', icon: CircleCheck },
}

function MovieStatusBadge({ status }) {
  const { label, icon: Icon } = statuses[status] ?? { label: 'Status unavailable', icon: Bookmark }

  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-text">
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </span>
  )
}

export default MovieStatusBadge

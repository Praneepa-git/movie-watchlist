export function getPosterSource(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  const source = value.trim()

  // Accept local public assets and explicit web URLs; other schemes are not posters.
  if (source.startsWith('/') && !source.startsWith('//') && !source.includes('\\')) {
    return source
  }

  try {
    const url = new URL(source)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function formatRating(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 10
    ? `${value} / 10`
    : 'Not rated'
}

export function formatDuration(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? `${value} ${value === 1 ? 'minute' : 'minutes'}`
    : 'Not recorded'
}

export function formatOptionalText(value, fallback = 'Not recorded') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

export function formatMovieDate(value) {
  if (typeof value !== 'string' || !value.trim()) return 'Not recorded'
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return 'Not recorded'

  // Watched dates are normalized to UTC by the API; keep date-only entries on that day.
  return new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

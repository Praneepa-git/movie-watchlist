const statuses = new Set(['PLANNED', 'WATCHING', 'WATCHED'])

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function inputValue(value) {
  return value === null || value === undefined ? '' : String(value)
}

export function createMovieFormValues(movie = {}) {
  return {
    title: movie.title ?? '',
    releaseYear: inputValue(movie.releaseYear),
    genre: movie.genre ?? '',
    director: movie.director ?? '',
    duration: inputValue(movie.duration),
    posterUrl: movie.posterUrl ?? '',
    description: movie.description ?? '',
    status: movie.status ?? 'PLANNED',
    rating: inputValue(movie.rating),
    review: movie.review ?? '',
    isFavorite: movie.isFavorite === true,
    watchedDate: typeof movie.watchedDate === 'string' ? movie.watchedDate.slice(0, 10) : '',
  }
}

function isCalendarDate(value) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return false
  const [, yearText, monthText, dayText] = match
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const monthLengths = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= monthLengths[month - 1]
}

/** Send only editable changes, preserving full saved timestamps and legacy optional values. */
export function getMovieUpdates(payload, original) {
  const baseline = createMovieFormValues(original)
  const updates = {}
  for (const [field, value] of Object.entries(payload)) {
    if (!Object.hasOwn(baseline, field)) continue
    let previous = baseline[field]
    if (['releaseYear', 'duration', 'rating'].includes(field)) previous = previous === '' ? null : Number(previous)
    else if (field === 'watchedDate') previous = previous || null
    else if (typeof previous === 'string') previous = previous.trim()
    // Compare the displayed calendar day, but omit unchanged dates to retain the exact ISO timestamp.
    if (!Object.is(value, previous)) updates[field] = value
  }
  return updates
}

/** Convert form strings to API types without turning blank nullable inputs into numeric zero. */
export function validateMovieForm(values, currentYear = new Date().getFullYear(), original) {
  const errors = {}
  const maximumReleaseYear = currentYear + 5
  const title = text(values.title)
  const genre = text(values.genre)
  const yearInput = text(values.releaseYear)
  const releaseYear = Number(yearInput)
  const durationInput = text(values.duration)
  const duration = durationInput ? Number(durationInput) : null
  const ratingInput = text(values.rating)
  const rating = ratingInput ? Number(ratingInput) : null
  const posterUrl = text(values.posterUrl)
  const watchedDate = text(values.watchedDate) || null

  if (!title) errors.title = 'Enter a movie title.'
  if (!genre) errors.genre = 'Enter a genre.'
  if (!yearInput) {
    errors.releaseYear = 'Enter a release year.'
  } else if (!Number.isInteger(releaseYear) || releaseYear < 1888 || releaseYear > maximumReleaseYear) {
    errors.releaseYear = `Enter a whole year between 1888 and ${maximumReleaseYear}.`
  }

  if (duration !== null && (!Number.isFinite(duration) || duration <= 0)) {
    errors.duration = 'Enter a positive number of minutes, or leave this blank.'
  }
  if (rating !== null && (!Number.isFinite(rating) || rating < 1 || rating > 10)) {
    errors.rating = 'Enter a rating between 1 and 10, or leave this blank.'
  }
  if (!statuses.has(values.status)) errors.status = 'Choose Planned, Watching or Watched.'
  if (typeof values.isFavorite !== 'boolean') errors.isFavorite = 'Choose whether this movie is a favorite.'

  if (posterUrl) {
    try {
      const url = new URL(posterUrl)
      if (!/^https?:\/\//i.test(posterUrl) || !['http:', 'https:'].includes(url.protocol)) {
        errors.posterUrl = 'Enter a full HTTP or HTTPS poster URL, or leave this blank.'
      }
    } catch {
      errors.posterUrl = 'Enter a full HTTP or HTTPS poster URL, or leave this blank.'
    }
  }
  if (watchedDate && !isCalendarDate(watchedDate)) {
    errors.watchedDate = 'Enter a valid calendar date in YYYY-MM-DD format.'
  }

  // Explicit fields keep server-owned IDs/timestamps and future UI-only values out of requests.
  const payload = {
    title,
    releaseYear,
    genre,
    director: text(values.director),
    duration,
    posterUrl,
    description: text(values.description),
    status: values.status,
    rating,
    review: text(values.review),
    isFavorite: values.isFavorite,
    watchedDate,
  }

  const submitted = original ? getMovieUpdates(payload, original) : payload
  // Legacy optional values need not satisfy a new form restriction unless the user changes them.
  if (original) {
    for (const field of Object.keys(errors)) {
      if (!Object.hasOwn(submitted, field)) delete errors[field]
    }
  }
  return { errors, payload: Object.keys(errors).length ? null : submitted }
}

export function averageRatingText(data) {
  return data.averageRating === null ? 'No rated movies' : `${Number(data.averageRating.toFixed(2))} / 10`
}

export function watchedTimeText(minutes) {
  // Round once before splitting so decimal durations never display an invalid 60 minutes.
  const rounded = Math.round(minutes)
  return `${Math.floor(rounded / 60)}h ${rounded % 60}m`
}

export function formatCount(count, noun = 'movie') {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

export function genreLabel(genre) {
  // Capitalization is presentation only; API grouping keys must remain canonical.
  return genre.replace(/(^|[\s/-])\p{L}/gu, letter => letter.toUpperCase())
}

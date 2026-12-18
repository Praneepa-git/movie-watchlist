export function averageRatingText(data) {
  return data.averageRating === null ? 'No rated movies' : `${Number(data.averageRating.toFixed(2))} / 10`
}

export function watchedTimeText(minutes) {
  // Round once before splitting so decimal durations never display an invalid 60 minutes.
  const rounded = Math.round(minutes)
  return `${Math.floor(rounded / 60)}h ${rounded % 60}m`
}

import { ApiError, apiRequest } from './apiClient.js'

export async function getStatistics({ signal } = {}) {
  const data = await apiRequest('/statistics', { signal })
  const counts = ['totalMovies', 'plannedMovies', 'watchingMovies', 'watchedMovies', 'watchlistCount', 'favoriteMovies', 'ratedMovies']
  const validCount = value => Number.isInteger(value) && value >= 0
  const validTotal = value => typeof value === 'number' && Number.isFinite(value) && value >= 0
  // Validate the chart inputs at the boundary so a malformed response becomes a retry state.
  if (!data || !counts.every(field => validCount(data[field]))
    || !(data.averageRating === null || (validTotal(data.averageRating) && data.averageRating >= 1 && data.averageRating <= 10))
    || !validTotal(data.completionPercentage) || data.completionPercentage > 100
    || !validTotal(data.totalWatchedDuration)
    || !Array.isArray(data.genreDistribution) || !data.genreDistribution.every(entry => entry && typeof entry.genre === 'string' && validCount(entry.count))
    || !Array.isArray(data.statusDistribution) || !data.statusDistribution.every(entry => entry && ['PLANNED', 'WATCHING', 'WATCHED'].includes(entry.status) && validCount(entry.count))
    || !Array.isArray(data.monthlyActivity) || data.monthlyActivity.length !== 6
    || !data.monthlyActivity.every(entry => entry && /^\d{4}-(0[1-9]|1[0-2])$/.test(entry.month) && validCount(entry.count))
    || !Array.isArray(data.recentlyAddedMovies) || !data.recentlyAddedMovies.every(movie => movie && typeof movie === 'object' && !Array.isArray(movie))) {
    throw new ApiError('The movie service returned invalid statistics. Please try again.', { code: 'INVALID_RESPONSE' })
  }
  return data
}

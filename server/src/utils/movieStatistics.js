import { validateWatchedDate } from './movieValidation.js';

const statuses = ['PLANNED', 'WATCHING', 'WATCHED'];
const compareText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const text = value => typeof value === 'string' ? value : '';

function validTime(value) {
  try {
    // Reuse input validation: Date.parse alone silently accepts impossible calendar dates.
    return Date.parse(validateWatchedDate(value));
  } catch {
    return null;
  }
}

/** Aggregate one complete storage snapshot without modifying its records. */
export function calculateStatistics(movies, now = new Date()) {
  const statusCounts = Object.fromEntries(statuses.map(status => [status, 0]));
  const genres = new Map();
  const monthlyActivity = Array.from({ length: 6 }, (_, index) => {
    // Starting on day one in UTC avoids end-of-month overflow and local timezone shifts.
    const date = new Date(now);
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() - 5 + index);
    return { month: date.toISOString().slice(0, 7), count: 0 };
  });
  const months = new Map(monthlyActivity.map(entry => [entry.month, entry]));
  let favoriteMovies = 0;
  let ratedMovies = 0;
  let ratingTotal = 0;
  let totalWatchedDuration = 0;

  for (const movie of movies) {
    if (!movie || typeof movie !== 'object' || Array.isArray(movie)) continue;
    if (statuses.includes(movie.status)) statusCounts[movie.status] += 1;
    if (movie.isFavorite === true) favoriteMovies += 1;
    // Personal ratings are independent of viewing status; unrated values never dilute the mean.
    if (typeof movie.rating === 'number' && Number.isFinite(movie.rating) && movie.rating >= 1 && movie.rating <= 10) {
      ratedMovies += 1;
      ratingTotal += movie.rating;
    }

    const genre = text(movie.genre).trim().toLowerCase() || 'unspecified';
    genres.set(genre, (genres.get(genre) ?? 0) + 1);

    if (movie.status === 'WATCHED') {
      // Planned runtimes and unknown durations do not represent time actually watched.
      if (typeof movie.duration === 'number' && Number.isFinite(movie.duration) && movie.duration > 0) {
        totalWatchedDuration += movie.duration;
      }
      const time = validTime(movie.watchedDate);
      const month = time === null ? null : new Date(time).toISOString().slice(0, 7);
      if (months.has(month)) months.get(month).count += 1;
    }
  }

  // Invalid added dates sort last; explicit text/ID ties keep the latest five repeatable.
  const recentlyAddedMovies = movies
    .filter(movie => movie && typeof movie === 'object' && !Array.isArray(movie))
    .map(movie => ({ movie, time: validTime(movie.addedDate) }))
    .sort((a, b) => {
      const dates = a.time === null ? (b.time === null ? 0 : 1)
        : b.time === null ? -1 : b.time - a.time;
      return dates || compareText(text(a.movie.title).toLowerCase(), text(b.movie.title).toLowerCase())
        || compareText(text(a.movie.title), text(b.movie.title))
        || compareText(text(a.movie.id), text(b.movie.id));
    })
    .slice(0, 5)
    .map(entry => entry.movie);

  return {
    totalMovies: movies.length,
    plannedMovies: statusCounts.PLANNED,
    watchingMovies: statusCounts.WATCHING,
    watchedMovies: statusCounts.WATCHED,
    watchlistCount: statusCounts.PLANNED + statusCounts.WATCHING,
    favoriteMovies,
    ratedMovies,
    // Null communicates an absent average; returning zero would look like a saved rating.
    averageRating: ratedMovies ? ratingTotal / ratedMovies : null,
    completionPercentage: movies.length ? statusCounts.WATCHED / movies.length * 100 : 0,
    totalWatchedDuration,
    // Canonical lowercase labels and lexical order do not depend on storage order or locale.
    genreDistribution: [...genres].sort(([a], [b]) => compareText(a, b)).map(([genre, count]) => ({ genre, count })),
    statusDistribution: statuses.map(status => ({ status, count: statusCounts[status] })),
    monthlyActivity,
    recentlyAddedMovies,
  };
}

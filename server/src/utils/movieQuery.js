import { MovieValidationError } from './movieValidation.js';

export const movieSortValues = [
  'added_desc', 'added_asc', 'title_asc', 'title_desc',
  'year_desc', 'year_asc', 'rating_desc', 'rating_asc',
];
const allowedFields = new Set(['search', 'genre', 'releaseYear', 'status', 'minRating', 'sort']);
const statuses = new Set(['PLANNED', 'WATCHING', 'WATCHED']);

export function parseMovieQuery(input) {
  const query = {};
  for (const [field, rawValue] of Object.entries(input)) {
    if (!allowedFields.has(field)) throw new MovieValidationError(`Unsupported movie query parameter: ${field}.`);
    if (typeof rawValue !== 'string') throw new MovieValidationError(`${field} must be supplied once as a string.`);
    const value = rawValue.trim();
    if (field === 'search') {
      query.search = value.toLowerCase();
    } else if (field === 'genre') {
      if (!value) throw new MovieValidationError('genre must not be blank.');
      query.genre = value.toLowerCase();
    } else if (field === 'releaseYear') {
      const year = Number(value);
      const maximum = new Date().getFullYear() + 5;
      if (!/^\d+$/.test(value) || !Number.isInteger(year) || year < 1888 || year > maximum) {
        throw new MovieValidationError(`releaseYear must be an integer between 1888 and ${maximum}.`);
      }
      query.releaseYear = year;
    } else if (field === 'status') {
      if (!statuses.has(value)) throw new MovieValidationError('status must be PLANNED, WATCHING, or WATCHED.');
      query.status = value;
    } else if (field === 'minRating') {
      const rating = Number(value);
      if (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(rating) || rating < 1 || rating > 10) {
        throw new MovieValidationError('minRating must be a number between 1 and 10.');
      }
      query.minRating = rating;
    } else {
      if (!movieSortValues.includes(value)) throw new MovieValidationError(`sort must be one of: ${movieSortValues.join(', ')}.`);
      query.sort = value;
    }
  }
  return query;
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function rating(movie) {
  return typeof movie.rating === 'number' && Number.isFinite(movie.rating) && movie.rating >= 1 && movie.rating <= 10 ? movie.rating : null;
}

function addedTime(movie) {
  const time = typeof movie.addedDate === 'string' ? Date.parse(movie.addedDate) : NaN;
  return Number.isFinite(time) ? time : null;
}

function compareNullable(a, b, direction) {
  // Missing values stay last in BOTH directions, instead of becoming zero/epoch dates.
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return (a - b) * direction;
}

/** Apply combined AND filters to a copy, keeping the stored order untouched. */
export function queryMovies(movies, query) {
  const result = movies.filter(movie => (
    (!query.search || movie.title.toLowerCase().includes(query.search))
    && (!query.genre || movie.genre.toLowerCase() === query.genre)
    && (query.releaseYear === undefined || movie.releaseYear === query.releaseYear)
    && (!query.status || movie.status === query.status)
    && (query.minRating === undefined || (rating(movie) !== null && rating(movie) >= query.minRating))
  ));
  if (!query.sort) return result;

  const direction = query.sort.endsWith('_desc') ? -1 : 1;
  result.sort((a, b) => {
    let primary;
    if (query.sort.startsWith('title_')) primary = compareText(a.title.toLowerCase(), b.title.toLowerCase()) * direction;
    else if (query.sort.startsWith('year_')) primary = (a.releaseYear - b.releaseYear) * direction;
    else if (query.sort.startsWith('rating_')) primary = compareNullable(rating(a), rating(b), direction);
    else primary = compareNullable(addedTime(a), addedTime(b), direction);
    // Explicit, locale-independent tie breakers make results repeatable across requests.
    return primary || compareText(a.title.toLowerCase(), b.title.toLowerCase())
      || compareText(a.title, b.title) || compareText(a.id, b.id);
  });
  return result;
}

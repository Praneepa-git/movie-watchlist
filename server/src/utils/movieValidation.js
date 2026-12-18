import { randomUUID } from 'node:crypto';

const movieStatuses = new Set(['PLANNED', 'WATCHING', 'WATCHED']);
const textFields = new Set(['title', 'genre', 'director', 'posterUrl', 'description', 'review']);
const editableFields = new Set([
  ...textFields, 'releaseYear', 'duration', 'status', 'rating', 'isFavorite', 'watchedDate',
]);

export class MovieValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MovieValidationError';
    this.status = 400;
  }
}

export function validateWatchedDate(value) {
  // Restrict accepted formats so Date.parse cannot guess ambiguous local dates.
  const match = typeof value === 'string' && value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2}))?$/,
  );

  if (!match) {
    throw new MovieValidationError('watchedDate must be null, YYYY-MM-DD, or an ISO timestamp with a timezone.');
  }

  const [, yearText, monthText, dayText, hourText, minuteText, secondText, timezone] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const invalidTime = hourText !== undefined && (
    Number(hourText) > 23 || Number(minuteText) > 59 || Number(secondText) > 59
    || (timezone !== 'Z' && (Number(timezone.slice(1, 3)) > 23 || Number(timezone.slice(4)) > 59))
  );

  // JavaScript normalizes dates such as February 30; check the calendar before parsing.
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > monthLengths[month - 1] || invalidTime) {
    throw new MovieValidationError('watchedDate must be a valid calendar date and time.');
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    throw new MovieValidationError('watchedDate must be a valid date.');
  }

  return date.toISOString();
}

function validateInput(input, partial) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)
    || (Object.getPrototypeOf(input) !== Object.prototype && Object.getPrototypeOf(input) !== null)) {
    throw new MovieValidationError('Movie input must be a JSON object.');
  }

  // A field allowlist protects server-owned metadata and catches misspelled client fields.
  const fields = Object.keys(input);

  for (const field of fields) {
    if (field === 'id' || field === 'addedDate') {
      throw new MovieValidationError(`${field} is managed by the server and cannot be supplied.`);
    }

    if (!editableFields.has(field)) {
      throw new MovieValidationError(`Unsupported movie field: ${field}.`);
    }
  }

  if (partial && fields.length === 0) {
    throw new MovieValidationError('At least one movie field must be supplied for an update.');
  }

  if (!partial) {
    for (const field of ['title', 'releaseYear', 'genre']) {
      if (!Object.hasOwn(input, field)) {
        throw new MovieValidationError(`${field} is required.`);
      }
    }
  }

  const validated = {};

  // Iterate only supplied keys: an omitted field must not erase a saved value on update.
  for (const field of fields) {
    const value = input[field];

    if (textFields.has(field)) {
      if (typeof value !== 'string') {
        throw new MovieValidationError(`${field} must be a string.`);
      }

      if ((field === 'title' || field === 'genre') && value.trim() === '') {
        throw new MovieValidationError(`${field} must not be blank.`);
      }

      validated[field] = value.trim();
      continue;
    }

    switch (field) {
      case 'releaseYear': {
        // Calculate this per request so the five-year release window advances each year.
        const maximumReleaseYear = new Date().getFullYear() + 5;

        if (!Number.isInteger(value) || value < 1888 || value > maximumReleaseYear) {
          throw new MovieValidationError(`releaseYear must be an integer between 1888 and ${maximumReleaseYear}.`);
        }
        break;
      }
      case 'duration':
        if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)) {
          throw new MovieValidationError('duration must be null or a positive number of minutes.');
        }
        break;
      case 'rating':
        if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 1 || value > 10)) {
          throw new MovieValidationError('rating must be null or a number between 1 and 10.');
        }
        break;
      case 'status':
        if (!movieStatuses.has(value)) {
          throw new MovieValidationError('status must be PLANNED, WATCHING, or WATCHED.');
        }
        break;
      case 'isFavorite':
        if (typeof value !== 'boolean') {
          throw new MovieValidationError('isFavorite must be a boolean.');
        }
        break;
      case 'watchedDate':
        validated[field] = value === null ? null : validateWatchedDate(value);
        continue;
    }

    validated[field] = value;
  }

  return validated;
}

export function createMovie(input) {
  const validated = validateInput(input, false);

  // Defaults apply only on creation. IDs and timestamps are generated here, never trusted
  // from clients; nullable optional values distinguish "not recorded" from a real zero.
  return {
    id: randomUUID(),
    duration: null,
    director: '',
    posterUrl: '',
    description: '',
    status: 'PLANNED',
    rating: null,
    review: '',
    isFavorite: false,
    watchedDate: null,
    ...validated,
    addedDate: new Date().toISOString(),
  };
}

export function validateMovieUpdate(input) {
  return validateInput(input, true);
}

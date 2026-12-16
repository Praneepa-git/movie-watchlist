import assert from 'node:assert/strict';
import test from 'node:test';
import { createMovie, MovieValidationError, validateMovieUpdate } from '../src/utils/movieValidation.js';
import errorHandler from '../src/middleware/errorHandler.js';

const validInput = { title: 'Interstellar', releaseYear: 2014, genre: 'Science fiction' };

function rejectsValidation(operation, message) {
  assert.throws(operation, (error) => {
    assert.ok(error instanceof MovieValidationError);
    assert.equal(error.status, 400);
    assert.match(error.message, message);
    return true;
  });
}

test('creation trims text and supplies the complete model with server-owned values', () => {
  const input = { ...validInput, title: '  Interstellar  ' };
  const before = Date.now();
  const movie = createMovie(input);

  assert.deepEqual(movie, {
    id: movie.id,
    title: 'Interstellar',
    releaseYear: 2014,
    genre: 'Science fiction',
    duration: null,
    director: '',
    posterUrl: '',
    description: '',
    status: 'PLANNED',
    rating: null,
    review: '',
    isFavorite: false,
    addedDate: movie.addedDate,
    watchedDate: null,
  });
  assert.match(movie.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(createMovie(validInput).id, movie.id);
  assert.ok(Date.parse(movie.addedDate) >= before);
  assert.ok(Date.parse(movie.addedDate) <= Date.now());
  assert.equal(input.title, '  Interstellar  ');
});

test('valid supplied optional fields and status values are preserved', () => {
  const optional = {
    duration: 169,
    director: 'Christopher Nolan',
    posterUrl: 'https://example.com/poster.jpg',
    description: 'Space exploration',
    status: 'WATCHED',
    rating: 9.5,
    review: 'Great movie',
    isFavorite: true,
    watchedDate: '2024-02-29',
  };
  const movie = createMovie({ ...validInput, ...optional });

  for (const [field, value] of Object.entries(optional)) {
    assert.equal(movie[field], field === 'watchedDate' ? '2024-02-29T00:00:00.000Z' : value);
  }

  for (const status of ['PLANNED', 'WATCHING', 'WATCHED']) {
    assert.deepEqual(validateMovieUpdate({ status }), { status });
  }

  for (const rating of [1, 10]) {
    assert.deepEqual(validateMovieUpdate({ rating }), { rating });
  }
});

test('missing, blank, or incorrectly typed required fields are rejected', () => {
  for (const field of ['title', 'releaseYear', 'genre']) {
    const input = { ...validInput };
    delete input[field];
    rejectsValidation(() => createMovie(input), new RegExp(field));
  }

  for (const title of ['', ' \n\t ', null, 42, {}, false]) {
    rejectsValidation(() => createMovie({ ...validInput, title }), /title/);
    rejectsValidation(() => validateMovieUpdate({ title }), /title/);
  }

  for (const genre of ['', '  ', null, [], 7]) {
    rejectsValidation(() => createMovie({ ...validInput, genre }), /genre/);
    rejectsValidation(() => validateMovieUpdate({ genre }), /genre/);
  }
});

test('release years include 1888 and the current year plus five, with both outer boundaries rejected', () => {
  const maximumReleaseYear = new Date().getFullYear() + 5;

  for (const releaseYear of [1888, new Date().getFullYear(), maximumReleaseYear]) {
    assert.equal(createMovie({ ...validInput, releaseYear }).releaseYear, releaseYear);
    assert.deepEqual(validateMovieUpdate({ releaseYear }), { releaseYear });
  }

  for (const releaseYear of [1887, maximumReleaseYear + 1]) {
    rejectsValidation(() => createMovie({ ...validInput, releaseYear }), /releaseYear/);
    rejectsValidation(() => validateMovieUpdate({ releaseYear }), /releaseYear/);
  }

  assert.deepEqual(validateMovieUpdate({ title: '  Updated  ' }), { title: 'Updated' });
  assert.deepEqual(validateMovieUpdate({ genre: '  Drama  ' }), { genre: 'Drama' });
});

test('invalid ratings, statuses, years, durations, and favorites are rejected on create and update', () => {
  const invalidValues = {
    rating: [0, -1, 10.1, NaN, Infinity, '8', false, undefined],
    status: ['', 'watched', 'FINISHED', null, 1, {}],
    releaseYear: [0, -10, 10000, 2014.5, '2014', null, NaN, Infinity],
    duration: [0, -1, NaN, Infinity, '120', false, undefined],
    isFavorite: ['true', 'false', 0, 1, null, undefined],
  };

  for (const [field, values] of Object.entries(invalidValues)) {
    for (const value of values) {
      const patch = { [field]: value };
      rejectsValidation(() => createMovie({ ...validInput, ...patch }), new RegExp(field));
      rejectsValidation(() => validateMovieUpdate(patch), new RegExp(field));
    }
  }
});

test('optional strings accept empty strings but reject null and non-string values', () => {
  for (const field of ['director', 'posterUrl', 'description', 'review']) {
    assert.deepEqual(validateMovieUpdate({ [field]: '  ' }), { [field]: '' });

    for (const value of [null, 10, false, {}, [], undefined]) {
      rejectsValidation(() => validateMovieUpdate({ [field]: value }), new RegExp(field));
    }
  }
});

test('partial updates preserve omitted values and accept explicit null only for nullable fields', () => {
  const movie = createMovie({ ...validInput, rating: 8, duration: 169 });
  const patch = validateMovieUpdate({ review: '  Recommended  ', rating: null });
  assert.deepEqual(patch, { review: 'Recommended', rating: null });
  assert.equal(Object.hasOwn(patch, 'title'), false);
  assert.equal(Object.hasOwn(patch, 'addedDate'), false);
  assert.equal({ ...movie, ...patch }.duration, 169);
  assert.deepEqual(validateMovieUpdate({ duration: null, watchedDate: null }), {
    duration: null, watchedDate: null,
  });
  rejectsValidation(() => validateMovieUpdate({}), /At least one/);
});

test('unsupported fields and client-owned identifiers or creation dates are rejected', () => {
  for (const field of ['id', 'addedDate', 'unknown', 'constructor', '__proto__']) {
    const patch = JSON.parse(`{"${field}":"client value"}`);
    rejectsValidation(() => createMovie({ ...validInput, ...patch }), new RegExp(field));
    rejectsValidation(() => validateMovieUpdate(patch), new RegExp(field));
  }

  for (const input of [null, undefined, [], 'movie', 42, true, new Date()]) {
    rejectsValidation(() => createMovie(input), /JSON object/);
    rejectsValidation(() => validateMovieUpdate(input), /JSON object/);
  }
});

test('dates require valid calendar components and an explicit format', () => {
  for (const watchedDate of [
    '', 'yesterday', '02/28/2024', '2023-02-29', '2024-02-30', '2024-00-10',
    '2024-13-01', '2024-04-31', '2024-01-00', '0000-01-01',
    '2024-01-01T24:00:00Z', '2024-01-01T10:60:00Z', '2024-01-01T10:00:60Z',
    '2024-01-01T10:00:00+24:00', '2024-01-01T10:00:00+05:60',
    '2024-01-01T10:00:00', 123, {}, undefined,
  ]) {
    rejectsValidation(() => validateMovieUpdate({ watchedDate }), /watchedDate/);
  }

  assert.equal(validateMovieUpdate({ watchedDate: '2024-02-29' }).watchedDate, '2024-02-29T00:00:00.000Z');
  assert.equal(validateMovieUpdate({ watchedDate: '2024-06-01T18:30:00+05:30' }).watchedDate, '2024-06-01T13:00:00.000Z');
  assert.equal(validateMovieUpdate({ watchedDate: '2000-02-29T12:30:00.123Z' }).watchedDate, '2000-02-29T12:30:00.123Z');
  rejectsValidation(() => validateMovieUpdate({ watchedDate: '1900-02-29' }), /watchedDate/);
});

test('middleware exposes validation messages using the existing JSON error format', () => {
  const response = {
    headersSent: false,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  const error = new MovieValidationError('title must not be blank.');
  errorHandler(error, {}, response, () => assert.fail('Validation error should be handled'));
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { success: false, message: 'title must not be blank.' });
});

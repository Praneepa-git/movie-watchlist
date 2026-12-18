import { mutateMovies, readMovies } from '../services/movieStorage.js';
import { createMovie as createValidatedMovie, validateMovieUpdate } from '../utils/movieValidation.js';
import { parseMovieQuery, queryMovies } from '../utils/movieQuery.js';

function findMovieIndex(movies, id) {
  const index = movies.findIndex(movie => movie.id === id);

  // A missing resource is a 404, unlike an empty filtered collection (HTTP 200 []).
  if (index === -1) {
    const error = new Error('Movie not found');
    error.status = 404;
    throw error;
  }

  return index;
}

export async function getMovies(req, res, next) {
  try {
    const query = parseMovieQuery(req.query);
    const movies = await readMovies();
    res.json(queryMovies(movies, query));
  } catch (error) {
    next(error);
  }
}

export async function getMovieById(req, res, next) {
  try {
    const movies = await readMovies();
    const index = findMovieIndex(movies, req.params.id);
    res.json(movies[index]);
  } catch (error) {
    next(error);
  }
}

export async function createMovie(req, res, next) {
  try {
    // Reject bad input before entering the file queue; publish success only after persistence.
    const movie = createValidatedMovie(req.body);
    await mutateMovies(movies => [...movies, movie]);
    res.status(201).location(`/api/movies/${movie.id}`).json(movie);
  } catch (error) {
    next(error);
  }
}

export async function updateMovie(req, res, next) {
  try {
    let updatedMovie;

    await mutateMovies((movies) => {
      // Look up and merge inside the queue so concurrent partial updates preserve each other.
      const index = findMovieIndex(movies, req.params.id);
      const updates = validateMovieUpdate(req.body);
      updatedMovie = { ...movies[index], ...updates };
      movies[index] = updatedMovie;
      return movies;
    });

    res.json(updatedMovie);
  } catch (error) {
    next(error);
  }
}

export async function deleteMovie(req, res, next) {
  try {
    await mutateMovies((movies) => {
      // Keep existence checking and removal together, including when two deletes compete.
      const index = findMovieIndex(movies, req.params.id);
      movies.splice(index, 1);
      return movies;
    });

    res.json({ success: true, message: 'Movie deleted successfully' });
  } catch (error) {
    next(error);
  }
}

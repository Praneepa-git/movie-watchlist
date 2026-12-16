import { readMovies } from '../services/movieStorage.js';

export async function getMovies(req, res, next) {
  try {
    const movies = await readMovies();
    res.json(movies);
  } catch (error) {
    next(error);
  }
}

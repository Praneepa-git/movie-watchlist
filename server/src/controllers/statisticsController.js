import { readMovies } from '../services/movieStorage.js';
import { calculateStatistics } from '../utils/movieStatistics.js';

export async function getStatistics(req, res, next) {
  try {
    // Read exactly once, without applying collection search or filter parameters.
    const movies = await readMovies();
    res.json(calculateStatistics(movies));
  } catch (error) {
    next(error);
  }
}

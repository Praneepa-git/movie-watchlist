import { Router } from 'express';
import {
  createMovie,
  deleteMovie,
  getMovieById,
  getMovies,
  updateMovie,
} from '../controllers/movieController.js';

const router = Router();

// PUT deliberately accepts partial fields so quick status/favorite changes preserve reviews.
router.get('/', getMovies);
router.get('/:id', getMovieById);
router.post('/', createMovie);
router.put('/:id', updateMovie);
router.delete('/:id', deleteMovie);

export default router;

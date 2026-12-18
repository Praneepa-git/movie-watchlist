import express from 'express';
import movieRoutes from './routes/movieRoutes.js';
import statisticsRoutes from './routes/statisticsRoutes.js';
import errorHandler from './middleware/errorHandler.js';
import { serveFrontend } from './middleware/serveFrontend.js';

// A factory lets production checks use an isolated build and storage instance.
export function createApp({ production = process.env.NODE_ENV === 'production', clientDirectory } = {}) {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ success: true, message: 'Movie Watchlist API is running' });
  });

  app.use('/api/movies', movieRoutes);
  app.use('/api/statistics', statisticsRoutes);

  // API misses must stay JSON even when a browser requests HTML in production.
  app.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: 'Endpoint not found' });
  });

  if (production) serveFrontend(app, clientDirectory);

  app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Endpoint not found' });
  });

  // Error middleware must follow the routes so it can handle their failures.
  app.use(errorHandler);
  return app;
}

export default createApp({ production: false });

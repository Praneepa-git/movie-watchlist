import express from 'express';
import movieRoutes from './routes/movieRoutes.js';
import statisticsRoutes from './routes/statisticsRoutes.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Movie Watchlist API is running',
  });
});

app.use('/api/movies', movieRoutes);
app.use('/api/statistics', statisticsRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint not found' });
});

// Error middleware must follow the routes so it can handle their failures.
app.use(errorHandler);

export default app;

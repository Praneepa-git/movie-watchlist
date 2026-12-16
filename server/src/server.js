import app from './app.js';
import { readMovies } from './services/movieStorage.js';

const port = process.env.PORT || 5000;

try {
  // Check storage before accepting requests so a broken data file is noticed early.
  await readMovies();

  const server = app.listen(port, () => {
    console.log(`Movie Watchlist API is listening on port ${port}`);
  });

  server.on('error', (error) => {
    console.error('Unable to start Movie Watchlist API:', error);
    process.exitCode = 1;
  });
} catch (error) {
  console.error('Unable to start Movie Watchlist API:', error);
  process.exitCode = 1;
}

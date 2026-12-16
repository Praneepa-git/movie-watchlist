import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolve from this module so running Node from another directory uses the same file.
const moviesFilePath = fileURLToPath(new URL('../../data/movies.json', import.meta.url));
let pendingFileRead = null;

async function initializeMoviesFile() {
  await mkdir(dirname(moviesFilePath), { recursive: true });

  try {
    // Exclusive creation prevents overwriting data if another request creates it first.
    await writeFile(moviesFilePath, '[]\n', { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') {
      throw error;
    }
  }
}

async function readMoviesFile() {
  try {
    return await readFile(moviesFilePath, 'utf8');
  } catch (error) {
    // Only a missing file can be initialized; permission and other failures must surface.
    if (error.code !== 'ENOENT') {
      throw error;
    }

    await initializeMoviesFile();
    return readFile(moviesFilePath, 'utf8');
  }
}

export async function readMovies() {
  // Share the full read, including initialization, so concurrent readers cannot
  // observe the empty file created before its first write has finished.
  if (!pendingFileRead) {
    pendingFileRead = readMoviesFile().finally(() => {
      // Clear failed operations too, allowing later requests to retry safely.
      pendingFileRead = null;
    });
  }

  const contents = await pendingFileRead;

  let movies;

  try {
    movies = JSON.parse(contents);
  } catch (error) {
    // Keep the original file untouched so damaged movie data can be recovered manually.
    throw new Error('Movie data contains invalid JSON. The file has not been changed.', {
      cause: error,
    });
  }

  if (!Array.isArray(movies)) {
    throw new Error('Movie data must contain a JSON array. The file has not been changed.');
  }

  return movies;
}

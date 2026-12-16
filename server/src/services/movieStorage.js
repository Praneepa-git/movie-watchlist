import { randomUUID } from 'node:crypto';
import * as fileSystem from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolve from this module so running Node from another directory uses the same file.
const moviesFilePath = fileURLToPath(new URL('../../data/movies.json', import.meta.url));

function parseMovies(contents) {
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

// Separate instances let tests use temporary files without touching project data.
// Production callers must share the exported instance below to share its queue.
export function createMovieStorage(filePath, fs = fileSystem) {
  let pendingFileRead = null;
  let operationQueue = Promise.resolve();

  function enqueue(operation) {
    const result = operationQueue.then(operation);
    // Keep the queue usable after a rejection while returning the error to its caller.
    operationQueue = result.catch(() => {});
    return result;
  }

  async function initializeMoviesFile() {
    await fs.mkdir(dirname(filePath), { recursive: true });

    try {
      // Exclusive creation protects existing data, including corrupted files.
      await fs.writeFile(filePath, '[]\n', { encoding: 'utf8', flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
    }
  }

  async function readMoviesFile() {
    try {
      return await fs.readFile(filePath, 'utf8');
    } catch (error) {
      // Only a missing file can be initialized; other filesystem failures must surface.
      if (error.code !== 'ENOENT') {
        throw error;
      }

      await initializeMoviesFile();
      return fs.readFile(filePath, 'utf8');
    }
  }

  async function readMovies() {
    // Share initialization as well as the read so no reader sees an unfinished file.
    // Reads join the queue so a mutation always starts from a fresh, committed file.
    if (!pendingFileRead) {
      pendingFileRead = enqueue(readMoviesFile).finally(() => {
        pendingFileRead = null;
      });
    }

    // Parse separately so callers receive independent arrays rather than shared objects.
    return parseMovies(await pendingFileRead);
  }

  async function writeMoviesAtomically(movies) {
    const contents = `${JSON.stringify(movies, null, 2)}\n`;
    const temporaryFilePath = join(dirname(filePath), `.${basename(filePath)}.${randomUUID()}.tmp`);
    let temporaryFileWritten = false;

    try {
      await fs.writeFile(temporaryFilePath, contents, { encoding: 'utf8', flag: 'wx' });
      temporaryFileWritten = true;
      // A rename in the same directory publishes the completed file in one operation.
      // Never delete the original first: a failed replacement must leave it intact.
      await fs.rename(temporaryFilePath, filePath);
    } catch (error) {
      // A partial write also needs cleanup. EEXIST during creation belongs to someone else.
      if (temporaryFileWritten || error.code !== 'EEXIST') {
        try {
          await fs.unlink(temporaryFilePath);
        } catch (cleanupError) {
          if (cleanupError.code !== 'ENOENT') {
            throw new AggregateError(
              [error, cleanupError],
              'Movie update failed and its temporary file could not be removed.',
            );
          }
        }
      }

      throw error;
    }
  }

  function mutateMovies(mutate) {
    return enqueue(async () => {
      if (typeof mutate !== 'function') {
        throw new TypeError('Movie mutation must be a function.');
      }

      // Keep the entire read-modify-write operation in the queue to prevent lost updates.
      const movies = parseMovies(await readMoviesFile());
      // The callback works only on this array; calling queued storage methods here would deadlock.
      const updatedMovies = await mutate(movies);

      if (!Array.isArray(updatedMovies)) {
        throw new TypeError('Movie mutation must return an array.');
      }

      await writeMoviesAtomically(updatedMovies);
      return updatedMovies;
    });
  }

  return { readMovies, mutateMovies };
}

const movieStorage = createMovieStorage(moviesFilePath);

export const readMovies = movieStorage.readMovies;
export const mutateMovies = movieStorage.mutateMovies;

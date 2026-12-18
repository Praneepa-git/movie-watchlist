import express from 'express';
import { statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultClientDirectory = fileURLToPath(new URL('../../../client/dist/', import.meta.url));

/** Serve only the compiled client; never make the repository or movie data a static root. */
export function serveFrontend(app, clientDirectory = defaultClientDirectory) {
  const directory = resolve(clientDirectory);
  const indexPath = join(directory, 'index.html');
  try {
    if (!statSync(indexPath).isFile()) throw new Error('index.html is not a file');
  } catch (cause) {
    throw new Error('Production frontend build is missing or unreadable. Run npm --prefix client run build before starting production.', { cause });
  }

  app.use(express.static(directory, { index: false, redirect: false, dotfiles: 'ignore' }));
  app.use((req, res, next) => {
    // Missing files must return 404 instead of index.html (which causes MIME/image errors).
    // Only document navigation uses the SPA fallback, including direct route refreshes.
    const isAsset = extname(req.path) || req.path === '/assets' || req.path.startsWith('/assets/')
      || req.path.split('/').some(segment => segment.startsWith('.'));
    if (!['GET', 'HEAD'].includes(req.method) || !req.accepts('html') || isAsset) return next();
    res.sendFile('index.html', { root: directory }, error => { if (error) next(error); });
  });
}

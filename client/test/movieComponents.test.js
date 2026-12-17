import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const requireClient = createRequire(new URL('../package.json', import.meta.url))
const { createElement } = requireClient('react')
const { renderToStaticMarkup } = requireClient('react-dom/server')
const { MemoryRouter } = requireClient('react-router-dom')
let vite
let MovieCard
let MovieGrid
let MoviePoster
let MovieDetails
let MovieStatusBadge
let MoviesProvider

const movie = {
  id: 'test/id',
  title: '<A movie title>',
  releaseYear: 2000,
  genre: 'Drama',
  status: 'WATCHED',
  rating: 8.5,
  isFavorite: true,
}

before(async () => {
  const { createServer } = await import(pathToFileURL(requireClient.resolve('vite')).href)
  // Transform JSX without opening a listening server or requiring a test dependency.
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)),
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
  MovieCard = (await vite.ssrLoadModule('/src/components/MovieCard.jsx')).default
  MovieGrid = (await vite.ssrLoadModule('/src/components/MovieGrid.jsx')).default
  MoviePoster = (await vite.ssrLoadModule('/src/components/MoviePoster.jsx')).default
  MovieDetails = (await vite.ssrLoadModule('/src/components/MovieDetails.jsx')).default
  MovieStatusBadge = (await vite.ssrLoadModule('/src/components/MovieStatusBadge.jsx')).default
  MoviesProvider = (await vite.ssrLoadModule('/src/context/MoviesProvider.jsx')).default
})

after(async () => {
  await vite?.close()
})

function render(Component, props) {
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(MoviesProvider, null, createElement(Component, props))))
}

test('cards provide one named details link with movie metadata and escaped text', () => {
  const html = render(MovieCard, { movie })
  assert.equal((html.match(/<a\b/g) ?? []).length, 1)
  assert.ok(html.includes('href="/movies/test%2Fid"'))
  assert.ok(html.includes('aria-labelledby='))
  assert.ok(html.includes('aria-describedby='))
  for (const text of ['&lt;A movie title&gt;', '2000', 'Drama', 'Watched', '8.5 / 10', 'Favorite']) {
    assert.ok(html.includes(text))
  }
  assert.ok(!html.includes('<A movie title>'))
  assert.ok(!html.match(/<a\b[\s\S]*?<\/a>/)[0].includes('<button'))
  assert.ok(html.includes('aria-pressed="true"'))
})

test('unrated, non-favorite cards do not invent ratings', () => {
  const html = render(MovieCard, { movie: { ...movie, rating: null, isFavorite: false } })
  assert.ok(html.includes('Not rated'))
  assert.ok(html.includes('Add to favorites'))
  assert.ok(!html.includes('0 / 10'))
})

test('poster fallbacks are local and accessible, while valid posters retain alt text and sizing', () => {
  for (const posterUrl of ['', null, 'not-a-url']) {
    const html = render(MoviePoster, { title: 'Test movie', posterUrl })
    assert.ok(html.includes('role="img"'))
    assert.ok(html.includes('aria-label="Poster unavailable for Test movie"'))
    assert.ok(!html.includes('<img'))
    assert.ok(html.includes('aspect-[2/3]'))
  }
  const html = render(MoviePoster, { title: 'Test movie', posterUrl: '/poster.png' })
  assert.ok(html.includes('src="/poster.png"'))
  assert.ok(html.includes('alt="Poster for Test movie"'))
  assert.ok(html.includes('loading="lazy"'))
})

test('grids retain list semantics and expose every movie as a details link', () => {
  const html = render(MovieGrid, { movies: [movie, { ...movie, id: 'second', title: 'Second movie' }] })
  assert.ok(html.includes('aria-label="Movies"'))
  assert.equal((html.match(/<li\b/g) ?? []).length, 2)
  assert.ok(html.includes('/movies/second'))
})

test('status badges label each supported status without adding controls', () => {
  for (const [status, label] of [['PLANNED', 'Planned'], ['WATCHING', 'Watching'], ['WATCHED', 'Watched']]) {
    const html = render(MovieStatusBadge, { status })
    assert.ok(html.includes(label))
    assert.ok(!html.includes('<button'))
  }
})

test('details render all supplied fields as read-only content', () => {
  const html = render(MovieDetails, { movie: {
    ...movie,
    director: 'A director',
    duration: 125,
    description: 'A description',
    review: 'A personal review',
    addedDate: '2026-12-17T12:00:00.000Z',
    watchedDate: '2026-12-18T00:00:00.000Z',
  } })
  for (const text of ['A director', '125 minutes', 'A description', 'A personal review', 'Dec 17, 2026', 'Dec 18, 2026', '8.5 / 10', 'Favorite']) {
    assert.ok(html.includes(text))
  }
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1)
  assert.ok(!html.includes('<button'))
})

test('missing optional details have explicit, non-misleading fallback text', () => {
  const html = render(MovieDetails, { movie: { ...movie, rating: null, isFavorite: false } })
  for (const text of ['Not recorded', 'Not rated', 'No description provided.', 'No review yet.', 'Not a favorite']) {
    assert.ok(html.includes(text))
  }
  assert.ok(!html.includes('undefined'))
  assert.ok(!html.includes('>null<'))
})

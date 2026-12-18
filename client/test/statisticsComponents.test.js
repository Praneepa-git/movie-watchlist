import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { calculateStatistics } from '../../server/src/utils/movieStatistics.js'

const requireClient = createRequire(new URL('../package.json', import.meta.url))
const { createElement } = requireClient('react')
const { renderToStaticMarkup } = requireClient('react-dom/server')
const { MemoryRouter } = requireClient('react-router-dom')
let vite
let Context
let DashboardPage
let StatisticsPage
let StatisticsCharts

before(async () => {
  const { createServer } = await import(pathToFileURL(requireClient.resolve('vite')).href)
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)),
    optimizeDeps: { noDiscovery: true, include: [] },
    // SSR transforms need no socket; disabling it avoids collisions with parallel suites.
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
  })
  Context = (await vite.ssrLoadModule('/src/context/MoviesContext.js')).default
  DashboardPage = (await vite.ssrLoadModule('/src/pages/DashboardPage.jsx')).default
  StatisticsPage = (await vite.ssrLoadModule('/src/pages/StatisticsPage.jsx')).default
  StatisticsCharts = (await vite.ssrLoadModule('/src/components/StatisticsCharts.jsx')).default
})
after(async () => { await vite?.close() })

function render(Component, statistics, props = {}) {
  return renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(Context.Provider, { value: {
      statistics, ensureStatistics() {}, loadStatistics() {}, ensureMovies() {}, pendingIds: new Set(),
    } }, createElement(Component, props))))
}

const data = calculateStatistics([
  { id: 'one', title: 'Recent movie', releaseYear: 2000, genre: 'Drama', status: 'WATCHED', rating: 8.5, duration: 125, isFavorite: true },
  { id: 'two', title: 'Planned movie', releaseYear: 2001, genre: 'Drama', status: 'PLANNED', rating: null },
], new Date('2026-01-31T12:00:00Z'))

test('dashboard renders real summary values, relevant links, recent cards and accessible progress', () => {
  const html = render(DashboardPage, { data, status: 'success' })
  for (const text of ['Dashboard', 'Total Movies', 'Watchlist', 'Watched Movies', 'Favorites', 'Average Rating', '8.5 / 10', '50.0% complete', '1 planned', '0 currently watching', 'Recently added', 'Recent movie']) assert.ok(html.includes(text), text)
  for (const path of ['/movies', '/movies/new', '/watchlist', '/watched', '/favorites', '/statistics', '/movies/one']) assert.ok(html.includes(`href="${path}"`), path)
  assert.ok(html.includes('<progress'))
  assert.ok(html.includes('aria-label="Watch completion"'))
})

test('dashboard and statistics share loading, error/retry and useful empty states', () => {
  for (const Component of [DashboardPage, StatisticsPage]) {
    const loading = render(Component, { data: null, status: 'loading' })
    assert.ok(loading.includes('Loading statistics...'))
    assert.ok(loading.includes('aria-busy="true"'))
    const failure = render(Component, { data: null, status: 'error', error: new Error('Fixture failure') })
    for (const text of ['role="alert"', 'Fixture failure', 'Try again']) assert.ok(failure.includes(text))
    const empty = render(Component, { data: calculateStatistics([]), status: 'empty' })
    for (const text of ['No movies yet', 'Add Movie', 'No rated movies', 'href="/movies/new"']) assert.ok(empty.includes(text))
    assert.ok(!empty.includes('NaN'))
    assert.ok(!empty.includes('undefined'))
  }
})

test('statistics renders watched hours, rating and completion metrics', () => {
  const html = render(StatisticsPage, { data, status: 'success' })
  for (const text of ['Total watched time', '2h 5m', '125 minutes recorded', 'Average rating', '8.5 / 10', '50.0%', '1 rated movies']) assert.ok(html.includes(text))
})

test('chart panels have full text summaries, UTC labels and explicit zero-data states', () => {
  const html = render(StatisticsCharts, {}, { data })
  for (const text of ['Viewing status distribution', 'Genre distribution', 'Monthly viewing activity', 'Watched: 1 movies', 'drama: 2 movies', 'Aug 2025: 0 movies', 'Jan 2026: 0 movies', 'No viewing activity recorded', 'Latest six calendar months (UTC)', 'recharts-responsive-container']) assert.ok(html.includes(text), text)
  const empty = render(StatisticsCharts, {}, { data: calculateStatistics([]) })
  assert.ok(empty.includes('No viewing status data available.'))
  assert.ok(empty.includes('No genre data available.'))
})

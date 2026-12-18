import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browserPath, createBrowserTest } from './helpers/browser.js'
import { calculateStatistics } from '../../server/src/utils/movieStatistics.js'
import { createMovie, validateMovieUpdate } from '../../server/src/utils/movieValidation.js'
import { parseMovieQuery, queryMovies } from '../../server/src/utils/movieQuery.js'

const base = { releaseYear: 2000, genre: 'Drama', posterUrl: '', review: '', rating: null, duration: null, isFavorite: false, watchedDate: null, addedDate: '2026-01-01T00:00:00Z' }
const fixture = [
  { ...base, id: 'planned', title: 'Planned movie', status: 'PLANNED', rating: 8.5, addedDate: '2026-02-01T00:00:00Z' },
  { ...base, id: 'watching', title: 'Watching movie', status: 'WATCHING', isFavorite: true, genre: 'A very long genre name that should wrap safely even on the smallest mobile screen' },
  { ...base, id: 'watched', title: 'Watched movie', status: 'WATCHED', rating: 9.25, duration: 125, watchedDate: new Date().toISOString() },
]

const initialize = `(() => {
  const scenario = new URL(location.href).searchParams.get('scenario');
  window.__statistics = { run: new URL(location.href).searchParams.get('run'), requests: [], hold: scenario === 'loading', fail: scenario === 'error', releases: [], aborts: 0 };
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (url, options = {}) => {
    const state = window.__statistics;
    state.requests.push({url: String(url), method: options.method || 'GET'});
    if (state.failMutation && options.method === 'PUT') {
      state.failMutation = false;
      return Response.json({success:false,message:'Mutation fixture failure'},{status:500});
    }
    if (String(url) !== '/api/statistics') return originalFetch(url, options);
    options.signal?.addEventListener('abort', () => { state.aborts++; });
    if (state.fail) return Response.json({success:false,message:'Statistics fixture failure'},{status:500});
    const snapshot = await originalFetch(url, options);
    // Deliberately ignore abort while held: the provider must also reject stale identities.
    if (state.hold) await new Promise(resolve => state.releases.push(resolve));
    return snapshot;
  };
})();`

async function fill(browser, values) {
  await browser.evaluate(`(() => {
    for (const [name,value] of Object.entries(${JSON.stringify(values)})) {
      const input = document.querySelector('form').elements.namedItem(name);
      const prototype = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
    }
  })()`)
}

async function navigate(browser, path) {
  await browser.evaluate(`document.querySelector('a[href="${path}"]').click()`)
  await browser.waitFor(`location.pathname === ${JSON.stringify(path)}`)
}

const statsReads = 'window.__statistics.requests.filter(request => request.url === "/api/statistics").length'
const summaryText = 'document.querySelector(\'[aria-label="Collection summary"]\')?.textContent'

test('dashboard and statistics browser workflows use isolated in-memory API fixtures', { skip: !browserPath, timeout: 120000 }, async (t) => {
  let movies = structuredClone(fixture)
  t.beforeEach(() => { movies = structuredClone(fixture) })
  const browser = await createBrowserTest(initialize, {
    async handleApi(request, response) {
      const url = new URL(request.url, 'http://localhost')
      const id = decodeURIComponent(url.pathname.split('/')[3] ?? '')
      let status = 200
      let result
      try {
        if (url.pathname === '/api/statistics') result = calculateStatistics(movies)
        else if (request.method === 'GET') {
          result = id ? movies.find(movie => movie.id === id) : queryMovies(movies, parseMovieQuery(Object.fromEntries(url.searchParams)))
          if (!result) { status = 404; result = { success: false, message: 'Movie not found' } }
        } else if (request.method === 'DELETE') {
          movies = movies.filter(movie => movie.id !== id)
          result = { success: true, message: 'Movie deleted successfully' }
        } else {
          let body = ''
          for await (const chunk of request) body += chunk
          const input = JSON.parse(body)
          if (request.method === 'POST') {
            result = createMovie(input)
            movies.push(result)
            status = 201
          } else {
            const index = movies.findIndex(movie => movie.id === id)
            result = { ...movies[index], ...validateMovieUpdate(input) }
            movies[index] = result
          }
        }
      } catch (error) { status = error.status ?? 500; result = { success: false, message: error.message } }
      response.writeHead(status, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify(result))
    },
  })
  let run = 0
  async function open(path) {
    run += 1
    await browser.open(`${path}${path.includes('?') ? '&' : '?'}run=${run}`)
    // Navigation acknowledgement may precede the new document; never inspect the prior page.
    await browser.waitFor(`window.__statistics?.run === '${run}' && Boolean(document.querySelector('main'))`)
  }
  try {
    await t.test('dashboard shares one request with statistics, links to details and charts resize on mobile', async () => {
      await open('/')
      await browser.waitFor(`Boolean(${summaryText})`)
      assert.ok((await browser.evaluate(summaryText)).includes('8.88 / 10'))
      assert.equal(await browser.evaluate(statsReads), 1)
      assert.equal(await browser.evaluate('window.__statistics.requests.length'), 1)
      assert.equal(await browser.evaluate('document.querySelectorAll("ul[aria-label=Movies] > li").length'), 3)
      await navigate(browser, '/statistics')
      await browser.waitFor('document.querySelectorAll(".recharts-wrapper > svg.recharts-surface").length === 3')
      assert.equal(await browser.evaluate(statsReads), 1)
      for (const width of [393, 768, 1024, 1440]) {
        await browser.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
        await browser.waitFor('Array.from(document.querySelectorAll(".recharts-wrapper > svg.recharts-surface")).every(node => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().width <= innerWidth)')
        assert.ok(await browser.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
      }
      assert.ok(await browser.evaluate('document.querySelector(\'[aria-label="Genre counts"]\').textContent.includes("A Very Long Genre Name")'))
      assert.equal(await browser.evaluate('document.querySelectorAll(\'[aria-label="Monthly viewing counts"] li\').length'), 6)
      await navigate(browser, '/')
      await navigate(browser, '/movies/planned')
      await browser.waitFor('document.querySelector("#movie-title")?.textContent === "Planned movie"')
      await browser.send('Emulation.clearDeviceMetricsOverride')
    })

    await t.test('loading, error and retry states recover on both pages without automatic retry loops', async () => {
      for (const path of ['/', '/statistics']) {
        await open(`${path}?scenario=loading`)
        await browser.waitFor('window.__statistics?.releases.length === 1')
        assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("Loading statistics...")'))
        await browser.evaluate('window.__statistics.releases.shift()()')
        await browser.waitFor('!document.querySelector("main [aria-busy=true]")')
        await open(`${path}?scenario=error`)
        await browser.waitFor('Boolean(document.querySelector("main [role=alert]"))')
        assert.equal(await browser.evaluate(statsReads), 1)
        await browser.evaluate('window.__statistics.fail=false;Array.from(document.querySelectorAll("main button")).find(button => button.textContent === "Try again").click()')
        await browser.waitFor('!document.querySelector("main [role=alert]") && !document.querySelector("main [aria-busy=true]")')
        assert.equal(await browser.evaluate(statsReads), 2)
      }
    })

    await t.test('empty collections and undated watched movies show accurate zero/unrated states', async () => {
      movies = []
      for (const path of ['/', '/statistics']) {
        await open(path)
        await browser.waitFor('document.querySelector("main")?.textContent.includes("No movies yet")')
        assert.ok(await browser.evaluate('Boolean(document.querySelector(\'main a[href="/movies/new"]\'))'))
        assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("No rated movies")'))
      }
      movies = [{ ...fixture[2], watchedDate: null, rating: null, duration: null }]
      await open('/statistics')
      await browser.waitFor('document.querySelector("main").textContent.includes("No viewing activity recorded")')
      assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("100.0%")'))
      assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("0h 0m")'))
      movies = structuredClone(fixture)
    })

    await t.test('favorite and viewing status changes refresh statistics while failed writes keep the cache', async () => {
      await open('/')
      await browser.waitFor(`Boolean(${summaryText})`)
      await browser.evaluate('window.__statistics.failMutation=true;document.querySelector(\'button[aria-label="Add to favorites: Planned movie"]\').click()')
      await browser.waitFor('Boolean(document.querySelector("article [role=alert]"))')
      assert.equal(await browser.evaluate(statsReads), 1)
      assert.ok((await browser.evaluate(summaryText)).includes('Favorites1'))
      await browser.evaluate('document.querySelector(\'button[aria-label="Add to favorites: Planned movie"]\').click()')
      await browser.waitFor(`${statsReads} === 2 && Boolean(${summaryText})`)
      assert.ok((await browser.evaluate(summaryText)).includes('Favorites2'))
      await navigate(browser, '/movies/planned')
      await browser.waitFor('Boolean(document.querySelector("#quick-status"))')
      await fill(browser, { status: 'WATCHED' })
      await browser.waitFor('Boolean(document.querySelector("#quick-watched-date"))')
      await fill(browser, { watchedDate: '2026-12-18' })
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('document.querySelector("form")?.textContent.includes("Viewing information updated.")')
      await navigate(browser, '/')
      await browser.waitFor(`${statsReads} === 3 && Boolean(${summaryText})`)
      assert.ok((await browser.evaluate(summaryText)).includes('Watched Movies2'))
      assert.ok(await browser.evaluate('document.querySelector("progress").value > 66'))
    })

    await t.test('creation, editing and deletion invalidate statistics and recent movie cards', async () => {
      await open('/')
      await browser.waitFor(`Boolean(${summaryText})`)
      await navigate(browser, '/movies/new')
      await browser.waitFor('Boolean(document.querySelector("form"))')
      await fill(browser, { title: 'Created stats movie', releaseYear: '2000', genre: 'Comedy' })
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('location.pathname === "/movies"')
      const created = movies.find(movie => movie.title === 'Created stats movie')
      assert.ok(created)
      await navigate(browser, '/')
      await browser.waitFor(`${statsReads} === 2 && Boolean(${summaryText})`)
      assert.ok((await browser.evaluate(summaryText)).includes('Total Movies4'))
      assert.equal(await browser.evaluate('document.querySelector("ul[aria-label=Movies] h2").textContent'), 'Created stats movie')
      await navigate(browser, `/movies/${created.id}`)
      await browser.waitFor('Boolean(document.querySelector("#movie-title"))')
      await navigate(browser, `/movies/${created.id}/edit`)
      await browser.waitFor('Boolean(document.querySelector("form [name=rating]"))')
      await fill(browser, { rating: '10', title: 'Edited stats movie' })
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('document.querySelector("#movie-title")?.textContent === "Edited stats movie"')
      await navigate(browser, '/')
      await browser.waitFor(`${statsReads} === 3 && Boolean(${summaryText})`)
      assert.ok((await browser.evaluate(summaryText)).includes('9.25 / 10'))
      await navigate(browser, `/movies/${created.id}`)
      await browser.waitFor('Boolean(document.querySelector("#movie-title"))')
      await browser.evaluate('Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("Delete Movie")).click()')
      await browser.waitFor('Boolean(document.querySelector("dialog[open]"))')
      await browser.evaluate('Array.from(document.querySelectorAll("dialog button")).find(button => button.textContent === "Confirm Delete").click()')
      await browser.waitFor('location.pathname === "/movies"')
      await navigate(browser, '/')
      await browser.waitFor(`${statsReads} === 4 && Boolean(${summaryText})`)
      assert.ok((await browser.evaluate(summaryText)).includes('Total Movies3'))
      assert.ok(!(await browser.evaluate('document.querySelector("main").textContent')).includes('Edited stats movie'))
    })

    await t.test('active search and combined filters do not affect full-collection statistics', async () => {
      await open('/movies')
      await browser.waitFor('Boolean(document.querySelector("#filter-search")) && document.querySelectorAll("ul[aria-label=Movies] > li").length === 3')
      await browser.evaluate(`(() => {
        const search=document.querySelector('#filter-search');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'Watching');search.dispatchEvent(new Event('input',{bubbles:true}));
        const status=document.querySelector('#filter-status');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(status,'WATCHING');status.dispatchEvent(new Event('change',{bubbles:true}));
      })()`)
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length === 1')
      await navigate(browser, '/statistics')
      await browser.waitFor('document.querySelectorAll(".recharts-wrapper > svg.recharts-surface").length === 3')
      assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("1 of 3 movies watched")'))
      assert.equal(await browser.evaluate(statsReads), 1)
      assert.ok(await browser.evaluate('window.__statistics.requests.filter(request => request.url.startsWith("/api/statistics")).every(request => !request.url.includes("?"))'))
    })

    await t.test('a late statistics response cannot overwrite a newer confirmed mutation snapshot', async () => {
      movies = structuredClone(fixture)
      await open('/?scenario=loading')
      await browser.waitFor('window.__statistics.releases.length === 1')
      await navigate(browser, '/movies')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length === 3')
      await browser.evaluate('document.querySelector(\'button[aria-label="Add to favorites: Planned movie"]\').click()')
      await browser.waitFor('Boolean(document.querySelector(\'button[aria-label="Remove from favorites: Planned movie"]\'))')
      assert.equal(await browser.evaluate('window.__statistics.aborts'), 1)
      await browser.evaluate('window.__statistics.hold = false')
      await navigate(browser, '/')
      await browser.waitFor(`${statsReads} === 2 && Boolean(${summaryText})`)
      assert.ok((await browser.evaluate(summaryText)).includes('Favorites2'))
      await browser.evaluate('window.__statistics.releases.shift()()')
      await browser.waitFor(`Boolean(${summaryText})`)
      assert.ok((await browser.evaluate(summaryText)).includes('Favorites2'))
    })
  } finally { await browser.close() }
})

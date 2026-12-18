import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as fs from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { browserPath, createBrowserTest } from './helpers/browser.js'

const initialize = `(() => {
  window.__polishRun = new URL(location.href).searchParams.get('run');
  if (new URL(location.href).searchParams.has('offline')) {
    const original = window.fetch.bind(window);
    window.fetch = async () => { throw new TypeError('Fixture backend unavailable'); };
    window.__restoreFetch = () => { window.fetch = original; };
  }
})();`

test('built production UI meets responsive and accessibility checks using isolated movie data', { skip: !browserPath, timeout: 120000 }, async (t) => {
  const serverDirectory = fileURLToPath(new URL('../../server/', import.meta.url))
  const directory = await fs.mkdtemp(join(serverDirectory, '.polish-ui-test-'))
  let browser
  t.after(async () => {
    await browser?.close()
    assert.equal(dirname(directory), serverDirectory.replace(/[\\/]$/, ''))
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  })
  await fs.cp(join(serverDirectory, 'src'), join(directory, 'src'), { recursive: true })
  await fs.mkdir(join(directory, 'data'))
  const dataPath = join(directory, 'data', 'movies.json')
  const base = { releaseYear: 2000, genre: 'Drama', posterUrl: '', rating: null, isFavorite: false, addedDate: '2026-01-01T00:00:00Z', watchedDate: null }
  const movies = [
    { ...base, id: 'poster', title: 'Valid poster movie', status: 'WATCHED', rating: 9.25, duration: 125, posterUrl: '/fixture-poster.svg', watchedDate: new Date().toISOString(), genre: 'A very long genre name to exercise wrapping on narrow screens' },
    { ...base, id: 'planned', title: 'Planned movie', status: 'PLANNED', description: 'Description '.repeat(40) },
    { ...base, id: 'watching', title: 'Watching movie', status: 'WATCHING', isFavorite: true, posterUrl: 'not-a-url' },
    { ...base, id: 'watched', title: 'Watched movie', status: 'WATCHED', review: 'Review '.repeat(40) },
  ]
  await fs.writeFile(dataPath, JSON.stringify(movies))
  const { createApp } = await import(pathToFileURL(join(directory, 'src', 'app.js')))
  const app = createApp({ production: true, clientDirectory: fileURLToPath(new URL('../dist/', import.meta.url)) })
  browser = await createBrowserTest(initialize, {
    handleRequest(request, response) {
      if (request.url === '/fixture-poster.svg') {
        response.writeHead(200, { 'Content-Type': 'image/svg+xml' })
        response.end('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="270"><rect width="180" height="270" fill="#E50914"/></svg>')
      } else app(request, response)
    },
  })
  let run = 0
  async function open(path) {
    run += 1
    await browser.open(`${path}${path.includes('?') ? '&' : '?'}run=${run}`)
    await browser.waitFor(`window.__polishRun === '${run}' && Boolean(document.querySelector('main h1')) && !document.querySelector('main [aria-busy="true"]')`)
    if (path === '/movies/new' || path.endsWith('/edit')) await browser.waitFor('Boolean(document.querySelector("form [name=title]"))')
    else if (path.startsWith('/movies/')) await browser.waitFor('Boolean(document.querySelector("#movie-title")) || document.querySelector("main h1")?.textContent === "Movie not found"')
    if (path === '/statistics') await browser.waitFor('document.querySelectorAll(".recharts-wrapper > svg.recharts-surface").length === 3')
  }
  const setWidth = width => browser.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })

  await t.test('all nine pages fit 393, 768, 1024 and 1440 pixels without clipping', async () => {
    for (const width of [393, 768, 1024, 1440]) {
      await setWidth(width)
      for (const path of ['/', '/movies', '/watchlist', '/watched', '/favorites', '/movies/poster', '/movies/new', '/movies/poster/edit', '/statistics']) {
        await open(path)
        assert.ok(await browser.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), `${path} at ${width}px`)
        assert.equal(await browser.evaluate('Boolean(document.querySelector("main [role=alert]"))'), false, `${path} at ${width}px`)
        assert.ok(await browser.evaluate(`Array.from(document.querySelectorAll('main input, main select, main textarea, main article, .recharts-wrapper')).every(node => {
          const rect=node.getBoundingClientRect(); return !rect.width || rect.left >= -1 && rect.right <= innerWidth + 1;
        })`), `Content bounds: ${path} at ${width}px`)
        if (path === '/movies') {
          assert.ok(await browser.evaluate('Array.from(document.querySelectorAll(".movie-grid article")).every(node => node.getBoundingClientRect().width <= 241)'))
          if (width === 393) assert.equal(await browser.evaluate('getComputedStyle(document.querySelector(".movie-grid")).gridTemplateColumns.split(" ").length'), 2)
        }
      }
    }
    assert.deepEqual(browser.diagnostics.exceptions, [])
    assert.deepEqual(browser.diagnostics.console, [])
    assert.deepEqual(browser.diagnostics.network, [])
  })

  await t.test('mobile navigation, keyboard focus, dialog trapping and Escape preserve accessibility', async () => {
    await setWidth(393)
    await open('/movies/poster')
    await browser.evaluate('document.querySelector(\'button[aria-label="Open navigation"]\').click()')
    await browser.waitFor('document.querySelector(\'button[aria-label="Close navigation"]\')?.getAttribute("aria-expanded") === "true"')
    await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await browser.waitFor('document.activeElement?.getAttribute("aria-label") === "Open navigation"')
    assert.notEqual(await browser.evaluate('getComputedStyle(document.activeElement).outlineStyle'), 'none')
    await browser.evaluate('const trigger=Array.from(document.querySelectorAll("main button")).find(button => button.textContent.includes("Delete Movie"));trigger.focus();trigger.click()')
    await browser.waitFor('Boolean(document.querySelector("dialog[open]"))')
    assert.equal(await browser.evaluate('document.activeElement.textContent'), 'Cancel')
    for (let index = 0; index < 4; index += 1) {
      await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      assert.ok(await browser.evaluate('document.activeElement === document.body || document.querySelector("dialog").contains(document.activeElement)'))
    }
    await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await browser.waitFor('!document.querySelector("dialog")')
    assert.ok(await browser.evaluate('document.activeElement.textContent.includes("Delete Movie")'))
    await open('/movies/new')
    await browser.evaluate('document.querySelector("form").requestSubmit()')
    await browser.waitFor('document.activeElement.getAttribute("role") === "alert"')
    assert.equal(await browser.evaluate('document.querySelectorAll("[aria-invalid=true]").length'), 3)
    assert.ok(await browser.evaluate(`Array.from(document.querySelectorAll('main input, main select, main textarea')).every(input => input.labels.length > 0)`))
    assert.ok(await browser.evaluate(`Array.from(document.querySelectorAll('[aria-invalid=true]')).every(input => input.getAttribute('aria-describedby').split(' ').every(id => document.getElementById(id)))`))
  })

  await t.test('manually entered HTTP poster URLs load, while missing and unavailable images fall back', async () => {
    await open('/movies/poster/edit')
    await browser.evaluate(`(() => {
      const input=document.querySelector('form [name=posterUrl]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,location.origin+'/fixture-poster.svg');
      input.dispatchEvent(new Event('input',{bubbles:true}));
    })()`)
    await browser.evaluate('document.querySelector("form").requestSubmit()')
    await browser.waitFor('document.querySelector("#movie-title")?.textContent === "Valid poster movie"')
    await browser.waitFor('document.querySelector("main img")?.naturalWidth === 180')
    const saved = JSON.parse(await fs.readFile(dataPath, 'utf8'))
    assert.match(saved[0].posterUrl, /^http:\/\/127\.0\.0\.1:\d+\/fixture-poster.svg$/)
    await open('/movies/watching')
    assert.ok(await browser.evaluate('Boolean(document.querySelector(\'[aria-label="Poster unavailable for Watching movie"]\'))'))
    saved[0].posterUrl = '/unavailable-poster.jpg'
    await fs.writeFile(dataPath, JSON.stringify(saved))
    await open('/movies/poster')
    await browser.waitFor('Boolean(document.querySelector(\'[aria-label="Poster unavailable for Valid poster movie"]\'))')
  })

  await t.test('missing records, offline API errors and retry remain clear without uncaught errors', async () => {
    await open('/movies/missing')
    assert.equal(await browser.evaluate('document.querySelector("main h1").textContent'), 'Movie not found')
    await open('/statistics?offline=1')
    await browser.waitFor('document.querySelector("main [role=alert]")?.textContent.includes("Unable to reach the movie service")')
    await browser.evaluate('window.__restoreFetch();Array.from(document.querySelectorAll("main button")).find(button => button.textContent === "Try again").click()')
    await browser.waitFor('document.querySelectorAll(".recharts-wrapper > svg.recharts-surface").length === 3')
    assert.deepEqual(browser.diagnostics.exceptions, [])
    // Intentional missing-record/image 404s remain visible in DevTools; app/chart warnings do not.
    assert.ok(browser.diagnostics.console.every(message => message.includes('404')), JSON.stringify(browser.diagnostics.console))
  })
})

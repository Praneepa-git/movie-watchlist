import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browserPath, createBrowserTest } from './helpers/browser.js'

const initializePage = `(() => {
  const existingMovie = { id: 'existing', title: 'Existing test movie', releaseYear: 2000, genre: 'Drama', status: 'PLANNED' };
  const scenario = new URL(location.href).searchParams.get('scenario');
  window.__formTest = { posts: [], reads: 0, movies: [existingMovie], complete: null };
  window.fetch = async (url, options = {}) => {
    if (String(url) === '/api/movies/existing' && options.method === 'GET') return Response.json(existingMovie);
    if (String(url) !== '/api/movies') throw new Error('Unexpected test API request');
    if (!options.method || options.method === 'GET') {
      window.__formTest.reads++;
      return Response.json(window.__formTest.movies);
    }
    if (options.method !== 'POST') throw new Error('Unexpected test mutation');
    const payload = JSON.parse(options.body);
    window.__formTest.posts.push(payload);
    if (scenario === 'network') throw new TypeError('Simulated connection failure');
    if (scenario === 'backend') return Response.json({success:false,message:'Backend validation test error'},{status:400});
    await new Promise(resolve => { window.__formTest.complete = resolve; });
    const movie = {...payload,id:'created-test-movie',addedDate:'2026-12-17T12:00:00.000Z'};
    window.__formTest.movies.push(movie);
    return Response.json(movie,{status:201});
  };
})();`

async function fill(browser, values) {
  await browser.evaluate(`(() => {
    const values = ${JSON.stringify(values)};
    for (const [name,value] of Object.entries(values)) {
      const input=document.querySelector('form').elements.namedItem(name);
      if(input.type==='checkbox') { if(input.checked!==value) input.click(); continue; }
      const prototype=input.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:input.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype,'value').set.call(input,value);
      input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));
    }
  })()`)
}

const requiredValues = { title: ' New test movie ', releaseYear: '2014', genre: ' Science fiction ' }

test('Add Movie form workflows with isolated API responses', { skip: !browserPath, timeout: 60000 }, async (t) => {
  const browser = await createBrowserTest(initializePage)
  try {
    await t.test('required validation is inline, focusable and prevents POST', async () => {
      await browser.open('/movies/new')
      await browser.waitFor('Boolean(document.querySelector("form"))')
      assert.equal(await browser.evaluate('window.__formTest.reads'), 0)
      assert.equal(await browser.evaluate('document.querySelector("[name=status]").value'), 'PLANNED')
      assert.equal(await browser.evaluate('document.querySelector("[name=isFavorite]").checked'), false)
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('Boolean(document.querySelector("[role=alert]"))')
      assert.equal(await browser.evaluate('document.querySelectorAll("[aria-invalid=true]").length'), 3)
      await browser.waitFor('document.activeElement.getAttribute("role")==="alert"')
      assert.equal(await browser.evaluate('window.__formTest.posts.length'), 0)
    })

    await t.test('creation synchronizes an already loaded collection and blocks duplicate submissions', async () => {
      await browser.open('/movies')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===1')
      await browser.evaluate(`document.querySelector('header a[href="/movies/new"]').click()`)
      await browser.waitFor('Boolean(document.querySelector("form"))')
      const posterUrl = `${await browser.evaluate('location.origin')}/poster.jpg`
      await fill(browser, { ...requiredValues, director: ' A director ', duration: '169.5', posterUrl, description: ' Description ', status: 'WATCHING', rating: '9.25', review: ' Review ', isFavorite: true, watchedDate: '2099-01-01' })
      await browser.evaluate('document.querySelector("form").requestSubmit(); document.querySelector("form").requestSubmit()')
      await browser.waitFor('window.__formTest.posts.length===1')
      assert.ok(await browser.evaluate('document.querySelector("button[type=submit]").disabled'))
      assert.ok(await browser.evaluate('document.querySelector("button[type=submit]").textContent.includes("Saving")'))
      const payload = await browser.evaluate('window.__formTest.posts[0]')
      assert.equal(payload.title, 'New test movie')
      assert.equal(payload.genre, 'Science fiction')
      assert.equal(payload.releaseYear, 2014)
      assert.equal(payload.duration, 169.5)
      assert.equal(payload.rating, 9.25)
      assert.equal(payload.isFavorite, true)
      assert.equal(payload.watchedDate, '2099-01-01')
      assert.ok(!Object.hasOwn(payload, 'id'))
      assert.ok(!Object.hasOwn(payload, 'addedDate'))
      await browser.evaluate('window.__formTest.complete()')
      await browser.waitFor('location.pathname==="/movies" && document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      assert.equal(await browser.evaluate('window.__formTest.reads'), 1)
      assert.ok(await browser.evaluate('Array.from(document.querySelectorAll("[role=status]")).some(node=>node.textContent.includes("was added"))'))
      assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("Existing test movie")'))
    })

    await t.test('direct creation loads the full collection and normalizes optional blanks', async () => {
      await browser.open('/movies/new')
      await browser.waitFor('Boolean(document.querySelector("form"))')
      await fill(browser, requiredValues)
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('window.__formTest.posts.length===1')
      const payload = await browser.evaluate('window.__formTest.posts[0]')
      assert.equal(payload.duration, null)
      assert.equal(payload.rating, null)
      assert.equal(payload.watchedDate, null)
      assert.equal(payload.posterUrl, '')
      assert.equal(payload.status, 'PLANNED')
      assert.equal(payload.isFavorite, false)
      await browser.evaluate('window.__formTest.complete()')
      await browser.waitFor('location.pathname==="/movies" && document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      assert.equal(await browser.evaluate('window.__formTest.reads'), 1)
    })

    for (const scenario of ['backend', 'network']) {
      await t.test(`${scenario} failure preserves values and never retries POST automatically`, async () => {
        await browser.open(`/movies/new?scenario=${scenario}`)
        await browser.waitFor('Boolean(document.querySelector("form"))')
        await fill(browser, { ...requiredValues, description: 'Keep these notes', rating: '8.5', isFavorite: true })
        await browser.evaluate('document.querySelector("form").requestSubmit()')
        await browser.waitFor('Boolean(document.querySelector("[role=alert]")) && !document.querySelector("button[type=submit]").disabled')
        assert.equal(await browser.evaluate('document.querySelector("[name=title]").value'), requiredValues.title)
        assert.equal(await browser.evaluate('document.querySelector("form [name=description]").value'), 'Keep these notes')
        assert.equal(await browser.evaluate('document.querySelector("[name=rating]").value'), '8.5')
        assert.equal(await browser.evaluate('document.querySelector("[name=isFavorite]").checked'), true)
        assert.equal(await browser.evaluate('window.__formTest.posts.length'), 1)
        assert.ok(await browser.evaluate(`document.querySelector('[role=alert]').textContent.includes(${JSON.stringify(scenario === 'backend' ? 'Backend validation test error' : 'Unable to reach the movie service')})`))
        assert.equal(await browser.evaluate('location.pathname'), '/movies/new')
      })
    }

    await t.test('Cancel works, mobile fields fit the viewport, and the edit form loads', async () => {
      await browser.open('/movies/new')
      await browser.waitFor('Boolean(document.querySelector("form"))')
      await browser.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 844, deviceScaleFactor: 1, mobile: true })
      assert.ok(await browser.evaluate('document.documentElement.scrollWidth<=innerWidth'))
      assert.equal(await browser.evaluate('Array.from(document.querySelectorAll("fieldset legend")).map(node=>node.textContent).join(",")'), 'Movie Information,Viewing Information')
      await browser.evaluate('document.querySelector("form button[type=button]").click()')
      await browser.waitFor('location.pathname==="/movies"')
      assert.equal(await browser.evaluate('window.__formTest.posts.length'), 0)
      await browser.open('/movies/existing/edit')
      await browser.waitFor('document.querySelector("h1")?.textContent==="Edit Movie" && Boolean(document.querySelector("form"))')
      assert.equal(await browser.evaluate('document.querySelector("form [name=title]").value'), 'Existing test movie')
    })
  } finally {
    await browser.close()
  }
})

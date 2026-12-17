import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as fs from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { browserPath, createBrowserTest } from './helpers/browser.js'

const initialize = `(() => {
  const nativeFetch=window.fetch.bind(window);
  window.__queries={calls:[],aborted:0,failNext:false,holdSearch:null};
  window.fetch=async(url,options={})=>{
    const parsed=new URL(url,location.origin),state=window.__queries;
    if(parsed.pathname==='/api/movies' && (!options.method || options.method==='GET')){
      state.calls.push(parsed.search);
      options.signal?.addEventListener('abort',()=>state.aborted++,{once:true});
      if(parsed.search && state.failNext){state.failNext=false;return Response.json({success:false,message:'Query fixture failure'},{status:500});}
      if(parsed.searchParams.get('search') && parsed.searchParams.get('search')===state.holdSearch){
        const response=await nativeFetch(url,{...options,signal:undefined});
        const snapshot=await response.json();
        await new Promise(resolve=>{state.release=resolve;});
        state.holdSearch=null;
        return Response.json(snapshot);
      }
    }
    return nativeFetch(url,options);
  };
})();`

async function change(browser, field, value) {
  await browser.evaluate(`(() => {
    const input=document.getElementById('filter-'+${JSON.stringify(field)});
    Object.getOwnPropertyDescriptor(input.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});
    input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));
  })()`)
}

const titles = 'Array.from(document.querySelectorAll("ul[aria-label=Movies] h2")).map(node=>node.textContent)'
const fixtures = [
  { id: 'alpha', title: 'Alpha Night', genre: 'Drama', releaseYear: 2000, status: 'PLANNED', rating: 9, addedDate: '2026-02-01T00:00:00Z' },
  { id: 'alphabet', title: 'ALPHABET', genre: 'Sci-fi', releaseYear: 2014, status: 'WATCHED', rating: 8.5, isFavorite: true, watchedDate: '2026-01-01T00:00:00Z', addedDate: '2026-01-01T00:00:00Z' },
  { id: 'beta', title: 'Beta', genre: 'Comedy', releaseYear: 2000, status: 'WATCHING', rating: null, addedDate: '2026-03-01T00:00:00Z' },
  { id: 'gamma', title: 'Gamma', genre: 'Drama', releaseYear: 2020, status: 'WATCHED', rating: 9.5, watchedDate: '2026-04-01T00:00:00Z', addedDate: '2026-04-01T00:00:00Z' },
  { id: 'delta', title: 'Delta', genre: 'Sci-fi', releaseYear: 2010, status: 'PLANNED', rating: null, addedDate: '2026-05-01T00:00:00Z' },
].map((movie) => ({ duration: null, director: '', posterUrl: '', description: '', review: '', watchedDate: null, isFavorite: false, ...movie }))

test('search UI integrates with the real API using isolated storage', { skip: !browserPath, timeout: 60000 }, async (t) => {
  const serverRoot = fileURLToPath(new URL('../../server/', import.meta.url))
  const directory = await fs.mkdtemp(join(serverRoot, '.browser-query-test-'))
  const dataPath = join(directory, 'data', 'movies.json')
  let browser
  try {
    await fs.cp(join(serverRoot, 'src'), join(directory, 'src'), { recursive: true })
    await fs.mkdir(dirname(dataPath))
    const reset = async (movies = fixtures) => fs.writeFile(dataPath, JSON.stringify(movies))
    await reset()
    const { default: app } = await import(pathToFileURL(join(directory, 'src', 'app.js')))
    browser = await createBrowserTest(initialize, { handleApi: app })
    async function openAll() {
      await browser.open('/movies')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===5')
    }

    await t.test('case-insensitive search, combined filters, complete option sets and Clear filters', async () => {
      await openAll()
      await change(browser, 'search', 'aLpHa')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      assert.deepEqual(await browser.evaluate(titles), ['Alpha Night', 'ALPHABET'])
      assert.equal(await browser.evaluate('document.querySelector("#filter-genre").options.length'), 4)
      assert.equal(await browser.evaluate('document.querySelector("#filter-releaseYear").options.length'), 5)
      for (const [field, value] of [['genre', 'Drama'], ['releaseYear', '2000'], ['status', 'PLANNED'], ['minRating', '9']]) await change(browser, field, value)
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===1')
      assert.deepEqual(await browser.evaluate(titles), ['Alpha Night'])
      const query = new URLSearchParams(await browser.evaluate('window.__queries.calls.at(-1)'))
      assert.equal(query.get('search'), 'aLpHa')
      assert.equal(query.get('genre'), 'Drama')
      assert.equal(query.get('releaseYear'), '2000')
      assert.equal(query.get('status'), 'PLANNED')
      assert.equal(query.get('minRating'), '9')
      await change(browser, 'status', 'WATCHED')
      await browser.waitFor('document.querySelector("main").textContent.includes("No movies match your filters")')
      assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("0 matching movies")'))
      await browser.evaluate('document.querySelector(\'section[aria-label="Search, filter and sort movies"] button\').click()')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===5')
      assert.equal(await browser.evaluate('document.querySelector("#filter-search").value'), '')
      assert.ok(await browser.evaluate('Array.from(document.querySelectorAll("select[id^=filter-]")).every(input=>input.value==="")'))
    })

    await t.test('sort controls use backend order and leave unrated movies last', async () => {
      await openAll()
      await change(browser, 'sort', 'rating_asc')
      await browser.waitFor(`${titles}.join(',')==='ALPHABET,Alpha Night,Gamma,Beta,Delta'`)
      await change(browser, 'sort', 'rating_desc')
      await browser.waitFor(`${titles}.join(',')==='Gamma,Alpha Night,ALPHABET,Beta,Delta'`)
      await change(browser, 'sort', 'added_desc')
      await browser.waitFor(`${titles}.join(',')==='Delta,Gamma,Beta,Alpha Night,ALPHABET'`)
      assert.equal(await browser.evaluate('document.querySelector("#filter-sort").options.length'), 9)
    })

    await t.test('typing is debounced and obsolete responses cannot replace newer results or Clear filters', async () => {
      await openAll()
      await browser.evaluate(`(() => {
        const input=document.querySelector('#filter-search');
        for(const value of ['a','al','alp']) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
          input.dispatchEvent(new Event('input',{bubbles:true}));
        }
      })()`)
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      assert.equal(await browser.evaluate('window.__queries.calls.filter(value=>value.includes("search=")).length'), 1)
      await browser.evaluate('window.__queries.holdSearch="alpha"')
      await change(browser, 'search', 'alpha')
      await browser.waitFor('Boolean(window.__queries.release)')
      await change(browser, 'search', 'beta')
      await browser.waitFor(`${titles}.join(',')==='Beta'`)
      await browser.evaluate('window.__queries.release()')
      await browser.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
      assert.deepEqual(await browser.evaluate(titles), ['Beta'])
      assert.ok(await browser.evaluate('window.__queries.aborted>0'))
      await browser.evaluate('window.__queries.release=null;window.__queries.holdSearch="gamma"')
      await change(browser, 'search', 'gamma')
      await browser.waitFor('Boolean(window.__queries.release)')
      await browser.evaluate('document.querySelector(\'section[aria-label="Search, filter and sort movies"] button\').click();window.__queries.release()')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===5')
    })

    await t.test('query errors expose retry without losing controls or the complete collection', async () => {
      await openAll()
      await browser.evaluate('window.__queries.failNext=true')
      await change(browser, 'genre', 'Comedy')
      await browser.waitFor('document.querySelector("main").textContent.includes("Query fixture failure")')
      await browser.evaluate('Array.from(document.querySelectorAll("main button")).find(button=>button.textContent==="Try again").click()')
      await browser.waitFor(`${titles}.join(',')==='Beta'`)
      assert.equal(await browser.evaluate('document.querySelector("#filter-genre").value'), 'Comedy')
      assert.equal(await browser.evaluate('document.querySelector("#filter-genre").options.length'), 4)
    })

    await t.test('mutations refresh filtered results and preserve complete collection membership', async () => {
      await openAll()
      await change(browser, 'status', 'PLANNED')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      await browser.evaluate('document.querySelector(\'button[aria-label="Add to favorites: Alpha Night"]\').click()')
      await browser.waitFor('Boolean(document.querySelector(\'button[aria-label="Remove from favorites: Alpha Night"]\')) && !document.querySelector("[aria-busy=true]")')
      assert.ok(await browser.evaluate('window.__queries.calls.filter(value=>value.includes("status=PLANNED")).length>=2'))
      await browser.evaluate('document.querySelector(\'nav a[href="/favorites"]\').click()')
      await browser.waitFor('location.pathname==="/favorites" && document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      await browser.evaluate('document.querySelector(\'nav a[href="/watchlist"]\').click()')
      await browser.waitFor('location.pathname==="/watchlist" && document.querySelectorAll("ul[aria-label=Movies] > li").length===3')
      await browser.evaluate('document.querySelector(\'nav a[href="/watched"]\').click()')
      await browser.waitFor('location.pathname==="/watched" && document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      assert.deepEqual(await browser.evaluate(titles), ['Gamma', 'ALPHABET'])
    })

    await t.test('empty collection differs from no matches, and controls fit mobile screens', async () => {
      await reset([])
      await browser.open('/movies')
      await browser.waitFor('document.querySelector("main")?.textContent.includes("No movies yet")')
      await change(browser, 'search', 'anything')
      assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("No movies yet")'))
      assert.ok(!await browser.evaluate('document.querySelector("main").textContent.includes("No movies match")'))
      await browser.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 844, deviceScaleFactor: 1, mobile: true })
      assert.ok(await browser.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    })
  } finally {
    await browser?.close()
    assert.equal(dirname(directory), serverRoot.replace(/[\\/]$/, ''))
    await fs.rm(directory, { recursive: true, force: true })
  }
})

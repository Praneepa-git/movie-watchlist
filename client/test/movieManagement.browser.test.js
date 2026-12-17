import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browserPath, createBrowserTest } from './helpers/browser.js'

const initialize = `(() => {
  const base={releaseYear:2000,genre:'Drama',director:'Director',duration:120,posterUrl:'',description:'Description',rating:8.5,review:'Keep this review',isFavorite:false,watchedDate:null,addedDate:'2026-01-01T00:00:00.000Z'};
  const movies=[{...base,id:'planned',title:'Planned movie',status:'PLANNED'},{...base,id:'watching',title:'Watching movie',status:'WATCHING',isFavorite:true},{...base,id:'old',title:'Old watched movie',status:'WATCHED',watchedDate:'2025-01-01T12:34:56.789Z',isFavorite:true},{...base,id:'recent',title:'New watched movie',status:'WATCHED',watchedDate:'2026-12-18T12:34:56.789Z'},{...base,id:'undated',title:'Undated movie',status:'WATCHED',watchedDate:null,rating:null,review:''}];
  window.__management={movies,puts:[],deletes:[],holdMutation:false,holdSingle:false,failPut:false,failDelete:false};
  window.fetch=async(url,options={})=>{
    const state=window.__management,method=options.method||'GET',id=decodeURIComponent(String(url).split('/')[3]||'');
    if(method==='GET'){
      if(String(url)==='/api/movies')return Response.json(state.movies);
      const movie=state.movies.find(movie=>movie.id===id);
      const snapshot=movie?{...movie}:null;
      if(state.holdSingle)await new Promise(resolve=>{state.releaseRead=resolve;state.holdSingle=false;});
      return snapshot?Response.json(snapshot):Response.json({success:false,message:'Movie not found'},{status:404});
    }
    if(method==='PUT'){
      const body=JSON.parse(options.body);state.puts.push({id,body});
      if(state.failPut){state.failPut=false;return Response.json({success:false,message:'Update test failure'},{status:500});}
      if(state.holdMutation)await new Promise(resolve=>{state.releaseMutation=resolve;state.holdMutation=false;});
      const index=state.movies.findIndex(movie=>movie.id===id);
      if(index<0)return Response.json({success:false,message:'Movie not found'},{status:404});
      const updates={...body};if(updates.watchedDate)updates.watchedDate=new Date(updates.watchedDate).toISOString();
      state.movies[index]={...state.movies[index],...updates};return Response.json(state.movies[index]);
    }
    if(method==='DELETE'){
      state.deletes.push(id);
      if(state.failDelete){state.failDelete=false;return Response.json({success:false,message:'Delete test failure'},{status:500});}
      if(state.holdMutation)await new Promise(resolve=>{state.releaseMutation=resolve;state.holdMutation=false;});
      state.movies=state.movies.filter(movie=>movie.id!==id);return Response.json({success:true,message:'Movie deleted successfully'});
    }
    throw new Error('Unexpected test request');
  };
})();`

async function fill(browser, values, selector = 'form') {
  await browser.evaluate(`(() => {
    const form=document.querySelector(${JSON.stringify(selector)});
    for(const [name,value] of Object.entries(${JSON.stringify(values)})){
      const input=form.elements.namedItem(name);
      if(input.type==='checkbox'){if(input.checked!==value)input.click();continue;}
      const prototype=input.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:input.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype,'value').set.call(input,value);
      input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));
    }
  })()`)
}

async function openDetails(browser, id) {
  await browser.open(`/movies/${id}`)
  await browser.waitFor('Boolean(document.querySelector("#movie-title"))')
}

async function navigateCollection(browser, path) {
  await browser.evaluate(`document.querySelector('nav a[href="${path}"]').click()`)
  await browser.waitFor(`location.pathname===${JSON.stringify(path)} && !document.querySelector('[aria-busy="true"]')`)
}

test('movie management workflows use only isolated REST fixtures', { skip: !browserPath, timeout: 60000 }, async (t) => {
  const browser = await createBrowserTest(initialize)
  try {
    await t.test('edit prepopulation, no-op submission and Cancel preserve the original timestamp', async () => {
      await browser.open('/movies/recent/edit')
      await browser.waitFor('Boolean(document.querySelector("form [name=title]"))')
      assert.equal(await browser.evaluate('document.querySelector("form [name=title]").value'), 'New watched movie')
      assert.equal(await browser.evaluate('document.querySelector("form [name=watchedDate]").value'), '2026-12-18')
      assert.equal(await browser.evaluate('document.querySelector("form [name=rating]").value'), '8.5')
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('document.querySelector("form").textContent.includes("No changes to save")')
      assert.equal(await browser.evaluate('window.__management.puts.length'), 0)
      await browser.evaluate('document.querySelector("form button[type=button]").click()')
      await browser.waitFor('Boolean(document.querySelector("#movie-title"))')
      assert.equal(await browser.evaluate('window.__management.movies.find(movie=>movie.id==="recent").watchedDate'), '2026-12-18T12:34:56.789Z')
    })

    await t.test('successful edits send changed fields once and update details and collections', async () => {
      await browser.open('/movies/recent/edit')
      await browser.waitFor('Boolean(document.querySelector("form [name=title]"))')
      await fill(browser, { title: 'Updated title', rating: '9.25', review: 'Updated review' })
      await browser.evaluate('window.__management.holdMutation=true;document.querySelector("form").requestSubmit();document.querySelector("form").requestSubmit()')
      await browser.waitFor('window.__management.puts.length===1')
      assert.deepEqual(await browser.evaluate('window.__management.puts[0].body'), { title: 'Updated title', rating: 9.25, review: 'Updated review' })
      await browser.evaluate('window.__management.releaseMutation()')
      await browser.waitFor('document.querySelector("#movie-title")?.textContent==="Updated title"')
      await navigateCollection(browser, '/watched')
      await browser.waitFor('document.querySelector("main").textContent.includes("Updated title")')
      assert.equal(await browser.evaluate('window.__management.movies.find(movie=>movie.id==="recent").watchedDate'), '2026-12-18T12:34:56.789Z')
    })

    await t.test('failed edits preserve entered values and leave server/cache records unchanged', async () => {
      await browser.open('/movies/planned/edit')
      await browser.waitFor('Boolean(document.querySelector("form [name=title]"))')
      await fill(browser, { title: 'Unsaved title' })
      await browser.evaluate('window.__management.failPut=true;document.querySelector("form").requestSubmit()')
      await browser.waitFor('Boolean(document.querySelector("form [role=alert]"))')
      assert.equal(await browser.evaluate('document.querySelector("form [name=title]").value'), 'Unsaved title')
      assert.equal(await browser.evaluate('window.__management.movies.find(movie=>movie.id==="planned").title'), 'Planned movie')
    })

    await t.test('delete requires confirmation, restores Cancel focus and retains records on failure', async () => {
      await openDetails(browser, 'planned')
      await browser.evaluate('Array.from(document.querySelectorAll("button")).find(button=>button.textContent.includes("Delete Movie")).click()')
      await browser.waitFor('Boolean(document.querySelector("dialog[open]"))')
      assert.ok(await browser.evaluate('document.querySelector("dialog").textContent.includes("Planned movie")'))
      assert.equal(await browser.evaluate('window.__management.deletes.length'), 0)
      assert.equal(await browser.evaluate('document.activeElement.textContent'), 'Cancel')
      await browser.evaluate('Array.from(document.querySelectorAll("dialog button")).find(button=>button.textContent==="Cancel").click()')
      await browser.waitFor('!document.querySelector("dialog")')
      assert.ok(await browser.evaluate('document.activeElement.textContent.includes("Delete Movie")'))
      await browser.evaluate('window.__management.failDelete=true;Array.from(document.querySelectorAll("button")).find(button=>button.textContent.includes("Delete Movie")).click()')
      await browser.waitFor('Boolean(document.querySelector("dialog[open]"))')
      await browser.evaluate('Array.from(document.querySelectorAll("dialog button")).find(button=>button.textContent==="Confirm Delete").click()')
      await browser.waitFor('document.querySelector("dialog").textContent.includes("Delete test failure")')
      assert.ok(await browser.evaluate('window.__management.movies.some(movie=>movie.id==="planned")'))
      await browser.evaluate('window.__management.holdMutation=true;const button=Array.from(document.querySelectorAll("dialog button")).find(button=>button.textContent==="Confirm Delete");button.click();button.click()')
      await browser.waitFor('window.__management.deletes.length===2')
      await browser.evaluate('window.__management.releaseMutation()')
      await browser.waitFor('location.pathname==="/movies" && document.querySelectorAll("ul[aria-label=Movies] > li").length===4')
      assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("was deleted")'))
    })

    await t.test('favorite failure is non-optimistic and successful toggles synchronize cards and details', async () => {
      await browser.open('/favorites')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      await browser.evaluate('window.__management.failPut=true;document.querySelector(\'button[aria-label="Remove from favorites: Watching movie"]\').click()')
      await browser.waitFor('Boolean(document.querySelector("article [role=alert]"))')
      assert.equal(await browser.evaluate('document.querySelectorAll("ul[aria-label=Movies] > li").length'), 2)
      await browser.evaluate('window.__management.holdMutation=true;const button=document.querySelector(\'button[aria-label="Remove from favorites: Watching movie"]\');button.click();button.click()')
      await browser.waitFor('window.__management.puts.length===2')
      assert.deepEqual(await browser.evaluate('window.__management.puts[1].body'), { isFavorite: false })
      await browser.evaluate('window.__management.releaseMutation()')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===1')
      await navigateCollection(browser, '/watchlist')
      await browser.evaluate('document.querySelector(\'a[href="/movies/watching"]\').click()')
      await browser.waitFor('Boolean(document.querySelector("#movie-title"))')
      assert.ok(await browser.evaluate('Boolean(document.querySelector(\'button[aria-label="Add to favorites: Watching movie"]\'))'))
      await browser.evaluate('document.querySelector(\'button[aria-label="Add to favorites: Watching movie"]\').click()')
      await browser.waitFor('Boolean(document.querySelector(\'button[aria-label="Remove from favorites: Watching movie"]\'))')
      await navigateCollection(browser, '/favorites')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===2')
      assert.ok(await browser.evaluate('Array.from(document.querySelectorAll("article a")).every(link=>!link.querySelector("button"))'))
    })

    await t.test('status transitions offer a date and preserve rating, review and existing timestamps', async () => {
      await openDetails(browser, 'planned')
      await fill(browser, { status: 'WATCHED' })
      assert.ok(await browser.evaluate('Boolean(document.querySelector("#quick-watched-date").value)'))
      await fill(browser, { watchedDate: '2099-01-02' })
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('window.__management.puts.length===1 && Boolean(document.querySelector("#movie-title"))')
      assert.deepEqual(await browser.evaluate('window.__management.puts[0].body'), { status: 'WATCHED', watchedDate: '2099-01-02' })
      assert.equal(await browser.evaluate('window.__management.movies.find(movie=>movie.id==="planned").review'), 'Keep this review')
      await navigateCollection(browser, '/watchlist')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===1')
      await navigateCollection(browser, '/watched')
      assert.equal(await browser.evaluate('document.querySelector("ul[aria-label=Movies] h2").textContent'), 'Planned movie')
      assert.ok(await browser.evaluate('document.querySelector("main").textContent.includes("Review available")'))
      await browser.evaluate('document.querySelector(\'a[href="/movies/planned"]\').click()')
      await browser.waitFor('Boolean(document.querySelector("#quick-status"))')
      await fill(browser, { status: 'WATCHING' })
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('window.__management.puts.length===2')
      assert.deepEqual(await browser.evaluate('window.__management.puts[1].body'), { status: 'WATCHING' })
      await browser.waitFor('!document.querySelector("form button[type=submit]").disabled')
      await fill(browser, { watchedDate: '' })
      await browser.evaluate('document.querySelector("form").requestSubmit()')
      await browser.waitFor('window.__management.puts.length===3')
      assert.deepEqual(await browser.evaluate('window.__management.puts[2].body'), { watchedDate: null })
    })

    await t.test('direct collection routes have correct membership and watched date ordering', async () => {
      for (const [route, expected] of [['/watchlist', ['Planned movie', 'Watching movie']], ['/watched', ['New watched movie', 'Old watched movie', 'Undated movie']], ['/favorites', ['Watching movie', 'Old watched movie']]]) {
        await browser.open(route)
        await browser.waitFor(`document.querySelectorAll('ul[aria-label=Movies] > li').length===${expected.length}`)
        assert.deepEqual(await browser.evaluate('Array.from(document.querySelectorAll("ul[aria-label=Movies] h2")).map(node=>node.textContent)'), expected)
      }
      await browser.open('/movies/missing')
      await browser.waitFor('document.querySelector("h1")?.textContent==="Movie not found"')
      await browser.open('/movies/missing/edit')
      await browser.waitFor('document.querySelector("h1")?.textContent==="Movie not found"')
      assert.equal(await browser.evaluate('document.querySelector("form")'), null)
    })

    await t.test('late individual reads cannot overwrite a confirmed favorite mutation', async () => {
      await browser.open('/movies')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===5')
      await browser.evaluate('window.__management.holdMutation=true;window.__management.holdSingle=true;document.querySelector(\'button[aria-label="Add to favorites: Planned movie"]\').click()')
      await browser.waitFor('window.__management.puts.length===1')
      await browser.evaluate('document.querySelector(\'a[href="/movies/planned"]\').click()')
      await browser.waitFor('Boolean(window.__management.releaseRead)')
      await browser.evaluate('window.__management.releaseMutation()')
      await browser.waitFor('window.__management.movies.find(movie=>movie.id==="planned").isFavorite')
      await browser.evaluate('window.__management.releaseRead()')
      await browser.waitFor('Boolean(document.querySelector(\'button[aria-label="Remove from favorites: Planned movie"]\'))')
      await navigateCollection(browser, '/favorites')
      await browser.waitFor('document.querySelectorAll("ul[aria-label=Movies] > li").length===3')
    })
  } finally {
    await browser.close()
  }
})

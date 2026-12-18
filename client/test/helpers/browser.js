import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import * as fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

export const browserPath = [
  process.env.MOVIE_WATCHLIST_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].find((candidate) => candidate && existsSync(candidate))

export async function createBrowserTest(initializePage, { handleApi, handleAsset, handleRequest } = {}) {
  const dist = fileURLToPath(new URL('../../dist/', import.meta.url))
  if (!existsSync(path.join(dist, 'index.html'))) throw new Error('Build the client before running browser tests.')
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'movie-watchlist-form-test-'))
  // Serve the frontend with an optional isolated API; never forward to the real backend.
  const server = http.createServer(async (request, response) => {
    if (handleRequest) return handleRequest(request, response)
    const pathname = new URL(request.url, 'http://localhost').pathname
    if (pathname.startsWith('/api/')) {
      if (handleApi) return handleApi(request, response)
      response.writeHead(500, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ success: false, message: 'An API mock was not installed.' }))
      return
    }
    if (handleAsset && await handleAsset(request, response)) return
    const candidate = path.resolve(dist, `.${pathname}`)
    if (candidate !== path.resolve(dist) && !candidate.startsWith(`${path.resolve(dist)}${path.sep}`)) {
      response.writeHead(403).end()
      return
    }
    const info = await fs.stat(candidate).catch(() => null)
    const file = info?.isFile() ? candidate : path.join(dist, 'index.html')
    response.setHeader('Content-Type', {
      '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
    }[path.extname(file)] || 'application/octet-stream')
    response.end(await fs.readFile(file))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  let socket
  let send
  let child
  let closed = false
  const diagnostics = { console: [], exceptions: [], network: [] }

  async function close() {
    if (closed) return
    closed = true
    if (send) {
      try { await send('Browser.close') } catch { /* A closing browser may close the socket before replying. */ }
    } else if (child) {
      child.kill()
    }
    socket?.close()
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    await delay(400)
    // Delete only the explicitly named temporary profile created by this test.
    if (path.dirname(profile) !== path.resolve(os.tmpdir()) || !path.basename(profile).startsWith('movie-watchlist-form-test-')) {
      throw new Error('Unexpected test profile cleanup path.')
    }
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 })
  }

  try {
    child = spawn(browserPath, [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run',
      '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
    ], { windowsHide: true, stdio: 'ignore' })
    child.unref()
    let port
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).trim().split(/\r?\n/)[0]
        break
      } catch { await delay(50) }
    }
    if (!port) throw new Error('The test browser did not start.')
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
    let commandId = 0
    const pending = new Map()
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data)
      // Keep actual browser diagnostics available to tests instead of hiding warnings.
      if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) {
        diagnostics.console.push(message.params.args.map(argument => argument.value ?? argument.description).join(' '))
      }
      if (message.method === 'Runtime.exceptionThrown') diagnostics.exceptions.push(message.params.exceptionDetails)
      if (message.method === 'Log.entryAdded' && ['error', 'warning'].includes(message.params.entry.level)) diagnostics.console.push(message.params.entry.text)
      if (message.method === 'Network.loadingFailed' && !message.params.canceled) diagnostics.network.push(message.params)
      const command = pending.get(message.id)
      if (!command) return
      clearTimeout(command.timer)
      pending.delete(message.id)
      if (message.error) command.reject(new Error(JSON.stringify(message.error)))
      else command.resolve(message.result)
    }
    send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++commandId
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Browser command timed out: ${method}`)) }, 8000)
      pending.set(id, { resolve, reject, timer })
      socket.send(JSON.stringify({ id, method, params }))
    })
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Log.enable')
    await send('Network.enable')
    await send('Page.addScriptToEvaluateOnNewDocument', { source: initializePage })
    const evaluate = async (expression) => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
      return result.result.value
    }
    const waitFor = async (expression) => {
      for (let attempt = 0; attempt < 150; attempt += 1) {
        if (await evaluate(expression)) return
        await delay(40)
      }
      throw new Error(`Browser condition failed: ${expression}\n${await evaluate('document.body.innerText')}`)
    }
    return {
      send, evaluate, waitFor, close, diagnostics,
      open: (pathname) => send('Page.navigate', { url: `${origin}${pathname}` }),
    }
  } catch (error) {
    await close()
    throw error
  }
}

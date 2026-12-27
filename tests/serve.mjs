// A plain file server for site/. Import serve(), or run: node tests/serve.mjs 8000
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../site/', import.meta.url))
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }
export const serve = (port = 0) => new Promise((done) => {
  const s = createServer(async (q, r) => {
    const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
    try { const body = await readFile(join(root, path.endsWith('/') ? path + 'index.html' : path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'text/html', 'cache-control': 'no-store' }); r.end(body) } catch { r.writeHead(404); r.end('Not found') }
  }).listen(port, () => done({ url: `http://localhost:${s.address().port}/`, close: () => s.close() }))
})
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log('Herd Unherd at', (await serve(+process.argv[2] || 8000)).url)

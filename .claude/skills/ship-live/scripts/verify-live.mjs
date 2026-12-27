// Is the live site exactly the folder in this repo? Compares every file, and waits while the host catches up.
// Usage: node verify-live.mjs <folder> <url> [minutes to wait, default 5]
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

const [folder, url, minutes = 5] = process.argv.slice(2)
if (!folder || !url) { console.error('Usage: verify-live.mjs <folder> <url> [minutes]'); process.exit(2) }
const base = url.endsWith('/') ? url : url + '/', hash = (b) => createHash('sha256').update(b).digest('hex')
const files = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => relative(folder, join(f.parentPath, f.name)).split(sep).join('/'))

async function differs(file) {
  try {
    const r = await fetch(base + file + '?v=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(30000) })
    if (!r.ok) return `${file} (${r.status})`
    return hash(Buffer.from(await r.arrayBuffer())) === hash(await readFile(join(folder, file))) ? null : `${file} (old or different)`
  } catch (e) { return `${file} (${e.message})` }
}
async function round(list) { const bad = [], todo = [...list]; await Promise.all(Array.from({ length: 12 }, async () => { while (todo.length) { const f = todo.pop(); if (await differs(f)) bad.push(f) } })); return bad }

const end = Date.now() + minutes * 60000
let bad = await round(files)
while (bad.length && Date.now() < end) { console.log(`${bad.length} of ${files.length} files not there yet, waiting`); await new Promise((r) => setTimeout(r, 10000)); bad = await round(bad) }
if (bad.length) { console.error('NOT LIVE:', bad.slice(0, 20)); process.exit(1) }
console.log(`Live: all ${files.length} files at ${base} match ${folder}/`)

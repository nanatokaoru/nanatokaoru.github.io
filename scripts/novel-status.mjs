// 统计逐话文稿覆盖情况：node scripts/novel-status.mjs
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const dir = path.join(root, 'src/data/novel/chapters')
const books = { main: 'book1-chapters.json', summer: 'book2-chapters.json', school: 'book3-chapters.json' }

function readJson (f) {
  return JSON.parse(fs.readFileSync(path.join(root, 'src/data', f), 'utf8'))
}

const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')) : []

for (const [part, file] of Object.entries(books)) {
  let chapters = []
  try {
    const data = readJson(file)
    chapters = Array.isArray(data) ? data : (data.chapters ?? [])
  } catch {
    chapters = []
  }
  const nums = chapters.map((c) => Number(c.num)).filter((n) => Number.isFinite(n))
  const done = files
    .filter((f) => f.startsWith(part + '-'))
    .map((f) => Number(f.slice(part.length + 1, -3)))
    .filter((n) => Number.isFinite(n))
  const missing = nums.filter((n) => !done.includes(n))
  let chars = 0
  for (const n of done) {
    const body = fs.readFileSync(path.join(dir, `${part}-${String(n).padStart(3, '0')}.md`), 'utf8')
    chars += body.replace(/^---[\s\S]*?---/, '').replace(/\s/g, '').length
  }
  console.log(
    `${part}: 已写 ${done.length}/${nums.length} 话，约 ${chars} 字` +
      (missing.length ? `；未写：${missing.slice(0, 20).join(',')}${missing.length > 20 ? ' …' : ''}` : '')
  )
}

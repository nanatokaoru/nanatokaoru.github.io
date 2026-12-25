#!/usr/bin/env node
/**
 * 生成 public/sitemap.xml：把站内所有可直达的页面列给搜索引擎。
 *
 * 话号清单直接从 `src/data/novel/chapters/<part>-<num>.md` 的文件名扫出来，
 * 跟构建期插件是同一个信息源，所以加话、加篇都不用改这里。
 * 开发时不用管；CI 与 `npm run build` 之前会各跑一次（幂等）。
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const ROOT = process.cwd()
const SITE = 'https://nanatokaoru.github.io'
const OUT = path.join(ROOT, 'public', 'sitemap.xml')
const CHAPTERS = path.join(ROOT, 'src', 'data', 'novel', 'chapters')
const PARTS = ['main', 'summer', 'school']
const GALLERY_KINDS = ['covers', 'pictures', 'dual']

function chapterNumbers() {
  if (!fs.existsSync(CHAPTERS)) return []
  const map = { main: [], summer: [], school: [] }
  for (const file of fs.readdirSync(CHAPTERS)) {
    const matched = file.match(/^([a-z]+)-(\d+)\.md$/)
    if (!matched) continue
    map[matched[1]]?.push(Number(matched[2]))
  }
  for (const part of PARTS) map[part].sort((a, b) => a - b)
  return map
}

function main() {
  const chapters = chapterNumbers()
  const today = new Date().toISOString().slice(0, 10)
  const urls = []

  const add = (loc, priority, changefreq = 'weekly') => urls.push({ loc, priority, changefreq })

  add('/', '1.0', 'daily')
  add('/novel', '0.9', 'weekly')
  add('/world', '0.8', 'weekly')
  for (const part of PARTS) {
    add(`/part/${part}`, '0.8', 'weekly')
    for (const kind of GALLERY_KINDS) add(`/part/${part}/gallery/${kind}`, '0.5', 'monthly')
    for (const num of chapters[part]) add(`/novel/${part}/${num}`, '0.7', 'monthly')
  }

  const body = urls
    .map(
      (item) => `  <url>
    <loc>${SITE}${item.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${item.changefreq}</changefreq>
    <priority>${item.priority}</priority>
  </url>`,
    )
    .join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`

  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, xml, 'utf8')
  console.log(`sitemap: ${urls.length} 条 → public/sitemap.xml`)
}

main()

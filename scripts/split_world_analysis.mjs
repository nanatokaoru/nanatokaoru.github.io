#!/usr/bin/env node
/**
 * 把 src/data/world-analysis.json 拆成「列表要用的元信息」和「一篇一个正文」。
 *
 * 世界观页面只是把十几篇文章的标题、分类、摘要铺成列表，原来却要下载整份
 * 235KB（gzip 86KB）的正文；单篇页也只用到其中一篇。拆开之后：
 *
 *   src/data/world-analysis-index.json     元信息（十几 KB）
 *   src/data/world-bodies/<slug>.json      每篇正文，按需 import
 *
 * 原始 world-analysis.json 保留为底本，应用不再 import 它。
 * 改完底本跑 `npm run world:split`。
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'src', 'data', 'world-analysis.json')
const indexPath = join(root, 'src', 'data', 'world-analysis-index.json')
const bodyDir = join(root, 'src', 'data', 'world-bodies')

const raw = JSON.parse(readFileSync(source, 'utf8'))
if (!Array.isArray(raw.articles) || raw.articles.length === 0) {
  console.error('world-analysis.json 里没有 articles')
  process.exit(1)
}

const index = {
  source: raw.source,
  sourceTitle: raw.sourceTitle,
  capturedAt: raw.capturedAt,
  articles: raw.articles.map(({ body: _body, ...meta }) => meta),
}
writeFileSync(indexPath, `${JSON.stringify(index, null, 0)}\n`, 'utf8')

mkdirSync(bodyDir, { recursive: true })
const keep = new Set()
for (const article of raw.articles) {
  const slug = String(article.slug || '').trim()
  if (!slug) {
    console.error('有一篇文章缺 slug')
    process.exit(1)
  }
  keep.add(`${slug}.json`)
  writeFileSync(
    join(bodyDir, `${slug}.json`),
    `${JSON.stringify({ body: article.body ?? '' })}\n`,
    'utf8',
  )
}
for (const file of readdirSync(bodyDir)) {
  if (!file.endsWith('.json') || keep.has(file)) continue
  rmSync(join(bodyDir, file))
}

const kb = (p) => (readFileSync(p).length / 1024).toFixed(1)
console.log(
  `已拆 ${raw.articles.length} 篇：索引 ${kb(indexPath)} KB，正文目录 ${kb(join(bodyDir, keep.values().next().value))} KB/篇量级`,
)

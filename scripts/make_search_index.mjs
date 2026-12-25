#!/usr/bin/env node
/**
 * 生成 public/search-index.json：站内搜索用的轻量清单。
 *
 * 只放「标题 + 一句副标题 + 跳转地址」，不放正文。236 话文稿正文 28.7 万字，
 * 打进索引会让搜索面板一次拖几百 KB；先做能定位到页的清单，全文检索留到二期。
 *
 * 四个信息源都是现成的，跟构建期插件同源，加话加文章不用改这里：
 *   - src/data/novel/chapters/<part>-<num>.md 的 front matter（文稿标题、卷号）
 *   - src/data/book{1,2,3}-chapters.json（漫画话名）
 *   - src/data/world-analysis-index.json（世界观文章）
 *   - src/data/world-cast.json（角色、地点）
 *
 * 幂等：内容没变时写出的字节一致。CI 与本地构建前各跑一次。
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const ROOT = process.cwd()
const OUT = path.join(ROOT, 'public', 'search-index.json')
const DATA = path.join(ROOT, 'src', 'data')
const CHAPTERS = path.join(DATA, 'novel', 'chapters')
const PARTS = ['main', 'summer', 'school']

function readJSON(file) {
  return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'))
}

function partLabels() {
  const meta = readJSON('catalog-meta.json')
  const labels = {}
  for (const part of PARTS) labels[part] = meta.parts?.[part]?.label ?? part
  return labels
}

/** front matter 只取 num/volume/title 三个键，正文一律不读进来。 */
function frontMatter(text) {
  const matched = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!matched) return {}
  const out = {}
  for (const line of matched[1].split(/\r?\n/)) {
    const pair = line.match(/^(\w+):\s*(.*)$/)
    if (pair) out[pair[1]] = pair[2].trim()
  }
  return out
}

function novelItems(labels) {
  if (!fs.existsSync(CHAPTERS)) return []
  return fs
    .readdirSync(CHAPTERS)
    .flatMap((file) => {
      const matched = file.match(/^([a-z]+)-(\d+)\.md$/)
      if (!matched) return []
      const part = matched[1]
      const num = Number(matched[2])
      const meta = frontMatter(fs.readFileSync(path.join(CHAPTERS, file), 'utf8'))
      const title = meta.title || ''
      return [
        {
          k: '小说',
          t: `第${num}话 ${title}`.trim(),
          s: `${labels[part] ?? part} · ${meta.volume ? `第${meta.volume}卷` : '未分卷'} · 文稿`,
          u: `/novel/${part}/${num}`,
        },
      ]
    })
}

function mangaItems(labels) {
  return PARTS.flatMap((part) => {
    const chapters = readJSON(`book${PARTS.indexOf(part) + 1}-chapters.json`)
    return chapters.flatMap((chapter) => {
      const num = Number(chapter.num)
      if (!Number.isFinite(num) || num <= 0) return []
      const name = (chapter.chapterName || '').trim()
      return [
        {
          k: '漫画',
          t: `第${num}话 ${name}`.trim(),
          s: `${labels[part] ?? part} · 漫画`,
          u: `/read?part=${part}&source=chapter&id=${num}`,
        },
      ]
    })
  })
}

function articleItems() {
  const index = readJSON('world-analysis-index.json')
  return (index.articles ?? []).flatMap((article) => {
    if (!article?.slug) return []
    return [
      {
        k: '世界观',
        t: String(article.title ?? '').trim(),
        s: [article.kicker, String(article.summary ?? '').trim()].filter(Boolean).join(' · ').slice(0, 80),
        u: `/world/article/${article.slug}`,
      },
    ]
  })
}

function castItems() {
  const cast = readJSON('world-cast.json')
  const characters = (cast.characters ?? []).flatMap((character) => {
    if (!character?.id || !character?.name) return []
    return [
      {
        k: '角色',
        t: String(character.name).trim(),
        s: ['角色', character.line || character.group || ''].filter(Boolean).join(' · '),
        u: `/world?char=${character.id}`,
      },
    ]
  })
  const places = (cast.places ?? []).flatMap((place) => {
    if (!place?.name) return []
    return [
      {
        k: '地点',
        t: String(place.name).trim(),
        s: ['地点', place.area, String(place.note ?? '').trim()]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 80),
        u: '/world#world-places',
      },
    ]
  })
  return [...characters, ...places]
}

function main() {
  const labels = partLabels()
  const items = [
    ...novelItems(labels),
    ...mangaItems(labels),
    ...articleItems(),
    ...castItems(),
  ].filter((item) => item.t)

  const payload = {
    v: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    count: items.length,
    items,
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, `${JSON.stringify(payload)}\n`, 'utf8')

  const byKind = items.reduce((acc, item) => {
    acc[item.k] = (acc[item.k] ?? 0) + 1
    return acc
  }, {})
  const kb = (fs.statSync(OUT).size / 1024).toFixed(1)
  console.log(
    `search-index: ${items.length} 条 / ${kb}KB → public/search-index.json`,
    byKind,
  )
}

main()

#!/usr/bin/env node
/**
 * 生成 src/data/catalog-meta.json：首页、篇章页、文稿目录真正需要的那点目录信息。
 *
 * 原来这三处都静态 import 十二份图册 JSON（book*-covers 一份就 306KB），
 * 于是入口包里躺着整套页面清单，读文稿的人也照付。这里把「篇名、张数、
 * 封面、每卷封面、三个图册的第一张」预先算成一份 4KB 的小表；
 * 完整图册只在画廊页按需 import。
 *
 * 图册数据变了之后跑 `npm run catalog:meta`。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = join(root, 'src', 'data')

const read = (name) => JSON.parse(readFileSync(join(dataDir, `${name}.json`), 'utf8'))

const PARTS = [
  { id: 'main', label: '本篇', book: 1 },
  { id: 'summer', label: '夏日篇', book: 2 },
  { id: 'school', label: '高校篇', book: 3 },
]

const parts = {}
for (const part of PARTS) {
  const chapters = read(`book${part.book}-chapters`)
  const covers = read(`book${part.book}-covers`)
  const pictures = read(`book${part.book}-pictures`)
  const dual = read(`book${part.book}-dual-pictures`)

  const volumeCovers = {}
  for (const item of covers) {
    if (item?.num == null || !item.leftImageUrl) continue
    volumeCovers[String(item.num)] = item.leftImageUrl
  }

  parts[part.id] = {
    label: part.label,
    cover: covers[0]?.leftImageUrl ?? chapters[0]?.leftImageUrl ?? '',
    counts: {
      chapters: chapters.length,
      covers: covers.length,
      pictures: pictures.length,
      dual: dual.length,
    },
    volumeCovers,
    firsts: {
      covers: covers[0]?.leftImageUrl ?? '',
      pictures: pictures[0]?.leftImageUrl ?? '',
      dual: { left: dual[0]?.leftImageUrl ?? '', right: dual[0]?.rightImageUrl ?? '' },
    },
  }
}

const out = join(dataDir, 'catalog-meta.json')
writeFileSync(out, `${JSON.stringify({ parts }, null, 0)}\n`, 'utf8')
console.log(`已写 src/data/catalog-meta.json：${(readFileSync(out).length / 1024).toFixed(1)} KB`)

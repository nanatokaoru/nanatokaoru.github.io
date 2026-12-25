#!/usr/bin/env node
/**
 * 部署体积体检：打印 dist 的总体积与图片占比，超线提前报警。
 *
 * GitHub Pages 单站上限 1 GB，压图脚本的闸门是成品图 900 MB——但那个数字是
 * 「图片」，不含 JS/CSS 与 404 副本。这里量真正要上传的 dist：
 *   800 MB 以上 → 警告（还能推，但下次加卷要留神）
 *   950 MB 以上 → 失败（Pages 很可能拒收，别白白跑完整套构建才发现）
 */

import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

const DIST = 'dist'
const WARN = 800 * 1024 * 1024
const FAIL = 950 * 1024 * 1024
const MB = 1024 * 1024

const size = (path) =>
  stat(path)
    .then(() => walk(path))
    .catch(() => 0)

async function walk(dir) {
  let total = 0
  const entries = await readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) total += await walk(path)
    else if (entry.isFile()) total += (await stat(path)).size
  }
  return total
}

const total = await size(DIST)
if (total === 0) {
  console.error('dist 不存在或为空，先跑 npm run build')
  process.exit(1)
}
const images = await size(join(DIST, 'image'))
const thumbs = await size(join(DIST, 'thumbs'))
const other = total - images - thumbs

console.log(
  `dist 合计 ${(total / MB).toFixed(0)}MB：图片 ${(images / MB).toFixed(0)}MB、` +
    `缩略图/${(thumbs / MB).toFixed(1)}MB、其余 ${(other / MB).toFixed(0)}MB`,
)

if (total > FAIL) {
  console.error(`超过 950MB，GitHub Pages 会拒收（上限 1GB）。先删图或提高压缩率再推。`)
  process.exit(1)
}
if (total > WARN) {
  console.warn(`已超 800MB，距 1GB 上限剩 ${((FAIL - total) / MB).toFixed(0)}MB 余量。`)
}

#!/usr/bin/env node
/**
 * 部署体积体检：打印 dist 的总体积、图片占比与 JS 体积，超线提前报警。
 *
 * 两种场景要分开算：
 * - CI：压图脚本先跑，dist/image 是 WebP 成品，1GB 上限才是真约束。
 * - 本地 `npm run build`：不做压图，dist/image 是几 GB 原图，按 1GB 判会永远红。
 *   所以只要 dist/image 里还有 .jpg/.png，就只做 JS 预算，跳过 Pages 判定。
 *
 * 阈值（2026-12 基线：JS 合计约 3.5MB、单块最大 ReadView 约 790KB）：
 *   dist 总量 > 800MB 警告 / > 950MB 失败（Pages 硬限 1GB）
 *   JS 合计 > 4MB 警告 / > 5MB 失败；单块 > 1MB 警告
 */

import { readdir, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'

const DIST = 'dist'
const WARN = 800 * 1024 * 1024
const FAIL = 950 * 1024 * 1024
const JS_WARN = 4 * 1024 * 1024
const JS_FAIL = 5 * 1024 * 1024
const CHUNK_WARN = 1024 * 1024
const MB = 1024 * 1024

const exists = (path) =>
  stat(path)
    .then(() => true)
    .catch(() => false)

async function walk(dir, onFile) {
  let total = 0
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) total += await walk(path, onFile)
    else if (entry.isFile()) {
      const bytes = (await stat(path)).size
      total += bytes
      onFile(path, bytes)
    }
  }
  return total
}

const size = (path, onFile = () => {}) => (exists(path) ? walk(path, onFile) : Promise.resolve(0))

if (!(await exists(DIST))) {
  console.error('dist 不存在，先跑 npm run build')
  process.exit(1)
}

let originalBytes = 0
const imageBytes = await size(join(DIST, 'image'), (path, bytes) => {
  const ext = extname(path).toLowerCase()
  if (ext === '.jpg' || ext === '.jpeg' || ext === '.png') originalBytes += bytes
})
const thumbs = await size(join(DIST, 'thumbs'))
const js = []
const jsBytes = await size(join(DIST, 'assets'), (path, bytes) => {
  if (extname(path) === '.js') js.push([path, bytes])
})
const total = await size(DIST)
const other = total - imageBytes - thumbs - jsBytes

const biggest = js.sort((a, b) => b[1] - a[1]).slice(0, 3)
const shortName = (path) => path.split(/[\\/]/).pop()

console.log(
  `dist 合计 ${(total / MB).toFixed(0)}MB：图片 ${(imageBytes / MB).toFixed(0)}MB、` +
    `缩略图 ${(thumbs / MB).toFixed(1)}MB、JS ${(jsBytes / MB).toFixed(2)}MB、其余 ${(other / MB).toFixed(0)}MB`,
)
console.log(
  `最大 JS 块：${biggest.map(([path, bytes]) => `${shortName(path)} ${(bytes / 1024).toFixed(0)}KB`).join('、')}`,
)

let failed = false
if (jsBytes > JS_FAIL) {
  console.error(`JS 合计 ${(jsBytes / MB).toFixed(2)}MB，超过 5MB 预算`)
  failed = true
} else if (jsBytes > JS_WARN) {
  console.warn(`JS 合计 ${(jsBytes / MB).toFixed(2)}MB，超过 4MB 预警线`)
}
for (const [path, bytes] of biggest) {
  if (bytes > CHUNK_WARN) console.warn(`单块超 1MB：${shortName(path)} ${(bytes / 1024).toFixed(0)}KB`)
}

if (originalBytes > 0) {
  console.log(
    `本地构建含未压原图 ${(originalBytes / MB).toFixed(0)}MB，跳过 Pages 1GB 判定（压图只在 CI 做）`,
  )
} else if (total > FAIL) {
  console.error(`超过 950MB，GitHub Pages 会拒收（上限 1GB）。先删未引用图或提高压缩率再推。`)
  failed = true
} else if (total > WARN) {
  console.warn(`已超 800MB，距 1GB 上限剩 ${((1000 * MB - total) / MB).toFixed(0)}MB 余量`)
}

process.exit(failed ? 1 : 0)

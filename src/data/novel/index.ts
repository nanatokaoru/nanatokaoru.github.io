import type { PartId } from '@/types/comic'
import { parseChapterSource } from './meta'
import manifest from 'virtual:novel-manifest'

/**
 * 一话一份的小说文稿。
 *
 * 文稿是**独立文件**：`src/data/novel/chapters/<part>-<num>.md`，开头用极简
 * front matter 声明 `num / volume / title`，`---` 之后就是正文，段落之间用
 * 一个空行分隔。新增一话只要丢一个 md 文件进来，不用改任何代码。
 *
 * 话号 / 卷 / 标题 / 字数由构建期插件（`src/data/novelManifestPlugin.ts`）现扫目录给出，
 * 所以目录、索引页、翻页都不需要正文；正文按篇章拆成独立 chunk，只在真正阅读时加载。
 */
export interface NovelChapterInfo {
  part: PartId
  num: number
  volume: number
  title: string
  /** 正文汉字数（不含标点空白） */
  chars: number
}

export const PARTS: readonly PartId[] = ['main', 'summer', 'school']

/**
 * 正文按**话**拆块：`import.meta.glob` 不加 eager，一话一个 chunk，
 * 读第 9 话只下第 9 话（约 1.4KB gzip），不再把整篇 160 话一起拖下来。
 */
const SOURCES = import.meta.glob('./chapters/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>

const LOADERS: Record<PartId, Map<number, () => Promise<string>>> = {
  main: new Map(),
  summer: new Map(),
  school: new Map(),
}

for (const [path, load] of Object.entries(SOURCES)) {
  const matched = path.match(/\/([a-z]+)-(\d+)\.md$/)
  if (!matched) continue
  const part = matched[1] as PartId
  LOADERS[part]?.set(Number(matched[2]), load)
}

/** 清单：标题、卷号、字数，同步可用 */
const grouped: Record<PartId, NovelChapterInfo[]> = { main: [], summer: [], school: [] }
for (const entry of manifest as NovelChapterInfo[]) {
  if (grouped[entry.part as PartId]) grouped[entry.part as PartId].push(entry)
}
for (const id of PARTS) grouped[id].sort((a, b) => a.num - b.num)

const CATALOG: Readonly<Record<PartId, readonly NovelChapterInfo[]>> = grouped

/** 话号集合：章节目录里逐卡判断「有没有文稿」时走 O(1) */
const NUM_SETS: Readonly<Record<PartId, ReadonlySet<number>>> = {
  main: new Set(grouped.main.map((item) => item.num)),
  summer: new Set(grouped.summer.map((item) => item.num)),
  school: new Set(grouped.school.map((item) => item.num)),
}

/** 正文缓存：`篇章-话号` → 段落 */
const CACHE = new Map<string, readonly string[]>()
const PENDING = new Map<string, Promise<readonly string[]>>()

function loadChapterParagraphs(part: PartId, num: number): Promise<readonly string[]> {
  const key = `${part}-${num}`
  const ready = CACHE.get(key)
  if (ready) return Promise.resolve(ready)
  const pending = PENDING.get(key)
  if (pending) return pending

  const loader = LOADERS[part]?.get(num)
  if (!loader) return Promise.resolve([])

  const task = loader()
    .then((raw) => {
      const text = parseChapterSource(raw).paragraphs
      CACHE.set(key, text)
      return text
    })
    .catch((): readonly string[] => [])
    .finally(() => {
      PENDING.delete(key)
    })

  PENDING.set(key, task)
  return task
}

export function novelCatalog(part: PartId): readonly NovelChapterInfo[] {
  return CATALOG[part] ?? []
}

export function hasNovel(part: PartId, num: number): boolean {
  return NUM_SETS[part]?.has(num) ?? false
}

export function novelChapterNums(part: PartId): readonly number[] {
  return novelCatalog(part).map((item) => item.num)
}

export function partHasNovel(part: PartId): boolean {
  return (CATALOG[part]?.length ?? 0) > 0
}

/** 某一话的正文段落；没收录返回空数组 */
export function loadNovelParagraphs(part: PartId, num: number): Promise<readonly string[]> {
  return loadChapterParagraphs(part, num)
}

/** 预取指定的一话（跨篇接力用） */
export function prefetchNovelChapter(part: PartId, num: number): void {
  void loadChapterParagraphs(part, num).catch(() => undefined)
}

/**
 * 预取当前话前后各 `radius` 话：点「上一话 / 下一话」之前正文已经在路上。
 * 只碰目录里真实存在的相邻话，不会跨篇乱拉。
 */
export function prefetchNovelNearby(part: PartId, num: number, radius = 2): void {
  const catalog = novelCatalog(part)
  const idx = catalog.findIndex((item) => item.num === num)
  if (idx < 0) return
  for (let i = idx - radius; i <= idx + radius; i += 1) {
    if (i === idx || i < 0 || i >= catalog.length) continue
    prefetchNovelChapter(part, catalog[i].num)
  }
}

export function novelNeighbors(catalog: readonly NovelChapterInfo[], num: number) {
  const idx = catalog.findIndex((chapter) => chapter.num === num)
  return {
    prev: idx > 0 ? catalog[idx - 1] : null,
    next: idx >= 0 && idx < catalog.length - 1 ? catalog[idx + 1] : null,
  }
}

export function novelTotalChars(part: PartId): number {
  return novelCatalog(part).reduce((sum, item) => sum + item.chars, 0)
}

/** 按本篇 → 夏日篇 → 高校篇 的顺序，找紧邻且确实收录了文稿的篇章 */
export function neighborNovelPart(part: PartId, delta: -1 | 1): PartId | null {
  const idx = PARTS.indexOf(part)
  if (idx < 0) return null
  for (let i = idx + delta; i >= 0 && i < PARTS.length; i += delta) {
    if (partHasNovel(PARTS[i])) return PARTS[i]
  }
  return null
}

/**
 * 篇章交界处的接力目标：读到本篇最后一话时给出夏日篇第一话，
 * 反之在第一话往回退给出上一篇的最后一话。整条线走完返回 null。
 */
export function crossPartChapter(part: PartId, delta: -1 | 1) {
  const target = neighborNovelPart(part, delta)
  if (!target) return null
  const list = novelCatalog(target)
  if (!list.length) return null
  const chapter = delta === 1 ? list[0] : list[list.length - 1]
  return { part: target, chapter }
}

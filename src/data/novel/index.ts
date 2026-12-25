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

type PartRaw = Record<string, string>

const LOADERS: Record<PartId, () => Promise<{ default: PartRaw }>> = {
  main: () => import('./parts/main'),
  summer: () => import('./parts/summer'),
  school: () => import('./parts/school'),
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

/** 正文缓存：篇章 → 话号 → 段落 */
const PARAGRAPHS = new Map<PartId, Map<number, string[]>>()
const PENDING = new Map<PartId, Promise<Map<number, string[]>>>()

function loadPartParagraphs(part: PartId): Promise<Map<number, string[]>> {
  const ready = PARAGRAPHS.get(part)
  if (ready) return Promise.resolve(ready)
  const pending = PENDING.get(part)
  if (pending) return pending

  const task = LOADERS[part]().then(({ default: raw }) => {
    const map = new Map<number, string[]>()
    for (const [path, text] of Object.entries(raw)) {
      const matched = path.match(/-(\d+)\.md$/)
      if (!matched) continue
      map.set(Number(matched[1]), parseChapterSource(text).paragraphs)
    }
    PARAGRAPHS.set(part, map)
    PENDING.delete(part)
    return map
  })

  PENDING.set(part, task)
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
export async function loadNovelParagraphs(part: PartId, num: number): Promise<string[]> {
  const map = await loadPartParagraphs(part)
  return map.get(num) ?? []
}

/** 空闲时预取整个篇章，跨篇换章不用等整块下载 */
export function prefetchNovelPart(part: PartId): Promise<unknown> {
  return loadPartParagraphs(part).catch(() => undefined)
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

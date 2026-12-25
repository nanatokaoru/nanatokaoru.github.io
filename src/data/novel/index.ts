import type { PartId } from '@/types/comic'
import manifest from 'virtual:novel-manifest'

/**
 * 一话一份的小说文稿。
 *
 * 文稿是**独立文件**：`src/data/novel/chapters/<part>-<num>.md`，开头用极简
 * front matter 声明 `num / volume / title`，`---` 之后就是正文，段落之间用
 * 一个空行分隔。新增一话只要丢一个 md 文件进来，不用改任何代码。
 *
 * 话号清单由构建期插件（`src/data/novelManifestPlugin.ts`）现扫目录给出，
 * 正文按篇章拆成独立 chunk，只有真正打开阅读页时才加载对应篇章。
 */
export interface NovelChapter {
  part: PartId
  num: number
  volume: number
  title: string
  paragraphs: string[]
  /** 正文汉字数（不含标点空白），列表页直接显示 */
  chars: number
}

const PARTS: readonly PartId[] = ['main', 'summer', 'school']

type PartRaw = Record<string, string>

const LOADERS: Record<PartId, () => Promise<{ default: PartRaw }>> = {
  main: () => import('./parts/main'),
  summer: () => import('./parts/summer'),
  school: () => import('./parts/school'),
}

/** 话号清单：同步可用的“有没有这一话”，不需要加载正文 */
const NUMS: Readonly<Record<PartId, ReadonlySet<number>>> = {
  main: new Set(manifest.filter((item) => item.part === 'main').map((item) => item.num)),
  summer: new Set(manifest.filter((item) => item.part === 'summer').map((item) => item.num)),
  school: new Set(manifest.filter((item) => item.part === 'school').map((item) => item.num)),
}

const CACHE = new Map<PartId, readonly NovelChapter[]>()
const PENDING = new Map<PartId, Promise<readonly NovelChapter[]>>()

function toNumber(raw: string | undefined): number | null {
  if (!raw) return null
  const n = Number(raw.trim())
  return Number.isInteger(n) ? n : null
}

function parseChapter(part: PartId, path: string, raw: string): NovelChapter | null {
  const file = path.split('/').pop() ?? ''
  const matched = file.match(/^([a-z]+)-(\d+)\.md$/)
  if (!matched) return null
  const num = Number(matched[2])

  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  let title = ''
  let volume = 1
  let bodyStart = 0

  if (lines[0]?.trim() === '---') {
    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i]
      if (line.trim() === '---') {
        bodyStart = i + 1
        break
      }
      const [key, ...rest] = line.split(':')
      const value = rest.join(':').trim().replace(/^["']|["']$/g, '')
      if (key?.trim() === 'title') title = value
      if (key?.trim() === 'volume') volume = toNumber(value) ?? 1
    }
  }

  const paragraphs = lines
    .slice(bodyStart)
    .join('\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)

  if (!paragraphs.length) return null

  const chars = paragraphs.reduce(
    (sum, text) => sum + (text.match(/[\u3400-\u9fff]/g)?.length ?? 0),
    0,
  )

  return { part, num, volume, title, paragraphs, chars }
}

/** 加载某篇章的全部文稿；同一篇章只解析一次，重复调用拿到同一个结果 */
export function loadNovelPart(part: PartId): Promise<readonly NovelChapter[]> {
  const ready = CACHE.get(part)
  if (ready) return Promise.resolve(ready)
  const pending = PENDING.get(part)
  if (pending) return pending

  const task = LOADERS[part]().then(({ default: raw }) => {
    const list = Object.entries(raw)
      .map(([path, text]) => parseChapter(part, path, text))
      .filter((chapter): chapter is NovelChapter => chapter !== null)
      .sort((a, b) => a.num - b.num)
    CACHE.set(part, list)
    PENDING.delete(part)
    return list
  })

  PENDING.set(part, task)
  return task
}

/** 已经加载过就直接返回，没有则返回空数组（视图里用 loadNovelPart 触发加载） */
export function peekingNovelPart(part: PartId): readonly NovelChapter[] {
  return CACHE.get(part) ?? []
}

export function hasNovel(part: PartId, num: number): boolean {
  return NUMS[part]?.has(num) ?? false
}

export function novelChapterNums(part: PartId): readonly number[] {
  return [...(NUMS[part] ?? [])].sort((a, b) => a - b)
}

export function partHasNovel(part: PartId): boolean {
  return NUMS[part]?.size > 0
}

export function novelNeighbors(chapters: readonly NovelChapter[], num: number) {
  const idx = chapters.findIndex((chapter) => chapter.num === num)
  return {
    prev: idx > 0 ? chapters[idx - 1] : null,
    next: idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : null,
  }
}

export function novelTotalChars(chapters: readonly NovelChapter[]): number {
  return chapters.reduce((sum, chapter) => sum + chapter.chars, 0)
}

export { PARTS }

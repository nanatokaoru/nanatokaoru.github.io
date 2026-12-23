import type { PartId } from '@/types/comic'

/**
 * 一话一份的小说文稿。
 *
 * 文稿是**独立文件**：`src/data/novel/chapters/<part>-<num>.md`，开头用极简
 * front matter 声明 `num / volume / title`，`---` 之后就是正文，段落之间用
 * 一个空行分隔。新增一话只要丢一个 md 文件进来，不用改任何代码。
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

const RAW = import.meta.glob('./chapters/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

function toNumber(raw: string | undefined): number | null {
  if (!raw) return null
  const n = Number(raw.trim())
  return Number.isInteger(n) ? n : null
}

function parseChapter(path: string, raw: string): NovelChapter | null {
  const file = path.split('/').pop() ?? ''
  const matched = file.match(/^([a-z]+)-(\d+)\.md$/)
  if (!matched) return null
  const part = matched[1] as PartId
  if (!PARTS.includes(part)) return null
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

const ALL: readonly NovelChapter[] = Object.entries(RAW)
  .map(([path, raw]) => parseChapter(path, raw))
  .filter((chapter): chapter is NovelChapter => chapter !== null)
  .sort((a, b) => a.num - b.num)

const BY_KEY = new Map<string, NovelChapter>(ALL.map((c) => [`${c.part}-${c.num}`, c]))

export function getNovelChapter(part: PartId, num: number): NovelChapter | null {
  return BY_KEY.get(`${part}-${num}`) ?? null
}

export function hasNovel(part: PartId, num: number): boolean {
  return BY_KEY.has(`${part}-${num}`)
}

/** 按卷分组，供目录与进度显示 */
export function listNovelChapters(part: PartId): readonly NovelChapter[] {
  return ALL.filter((c) => c.part === part)
}

export function novelNeighbors(part: PartId, num: number) {
  const list = listNovelChapters(part)
  const idx = list.findIndex((c) => c.num === num)
  return {
    prev: idx > 0 ? list[idx - 1] : null,
    next: idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null,
  }
}

export function novelTotalChars(part: PartId): number {
  return listNovelChapters(part).reduce((sum, c) => sum + c.chars, 0)
}

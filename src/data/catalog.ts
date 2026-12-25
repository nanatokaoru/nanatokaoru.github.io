import type { GalleryKind, PartId, ReadSource } from '@/types/comic'

import meta from '@/data/catalog-meta.json'
import book1Chapters from '@/data/book1-chapters.json'
import book2Chapters from '@/data/book2-chapters.json'
import book3Chapters from '@/data/book3-chapters.json'
import volumeMaxPages from '@/data/volume-max-pages.json'
import { pagesInRange } from './chapterPages'
import { staticAspect } from './pageAspects'

export type { GalleryKind, PartId, ReadSource }

/**
 * 目录的「骨架」：篇章、章节页清单、页宽高比。
 *
 * 图册（封面图 / 彩图 / 双页图，共 350KB）已经挪到 `./gallery`，只在画廊页
 * 动态 import；首页、篇章页、文稿页要的张数、封面、每卷封面来自构建前生成的
 * `catalog-meta.json`（3.4KB）。
 */

interface RawChapter {
  chapterName?: string
  leftImageUrl?: string
  rightImageUrl?: string
  num?: number
  pages?: string[]
}

interface PartMetaRaw {
  label: string
  cover: string
  counts: { chapters: number; covers: number; pictures: number; dual: number }
  volumeCovers: Record<string, string>
  firsts: { covers: string; pictures: string; dual: { left: string; right: string } }
}

const META = (meta as { parts: Record<PartId, PartMetaRaw> }).parts

const PART_IDS: PartId[] = ['main', 'summer', 'school']

const CHAPTERS: Record<PartId, RawChapter[]> = {
  main: book1Chapters,
  summer: book2Chapters,
  school: book3Chapters,
}

export function isPartId(v: string): v is PartId {
  return (PART_IDS as string[]).includes(v)
}

export function isGalleryKind(v: string): v is GalleryKind {
  return v === 'covers' || v === 'pictures' || v === 'dual'
}

export function isReadSource(v: string): v is ReadSource {
  return v === 'chapter' || isGalleryKind(v)
}

export function getPartMeta(part: PartId) {
  const info = META[part]
  return {
    id: part,
    label: info.label,
    counts: info.counts,
    coverUrl: info.cover,
    /** 每卷封面（卷号 → 图），篇章页与文稿目录按卷展示用 */
    volumeCovers: info.volumeCovers,
    /** 三个图册各自的第一张，篇章页的「特别展示」预览用 */
    firsts: info.firsts,
  }
}

export function listParts() {
  return PART_IDS.map(getPartMeta)
}

export function listChapters(part: PartId) {
  return CHAPTERS[part].map((c) => ({
    num: c.num ?? 0,
    chapterName: c.chapterName,
    leftImageUrl: c.leftImageUrl ?? '',
  }))
}

export function chapterVolumeLabel(url: string): string {
  const match = url.match(/Vol\.(\d+)/i)
  if (!match) return '未分卷'
  return `第 ${Number(match[1])} 卷`
}

export function listChapterGroups(part: PartId) {
  const chapters = listChapters(part)
  const groups: { volume: string; chapters: ReturnType<typeof listChapters> }[] = []
  let lastVolume = '未分卷'
  for (const chapter of chapters) {
    const parsed = chapterVolumeLabel(chapter.leftImageUrl)
    // Some late covers use /image/nanatokaoru/cover-*.jpg without Vol.
    // Keep them in the nearest preceding volume so the list stays continuous.
    const volume = parsed === '未分卷' ? lastVolume : parsed
    if (parsed !== '未分卷') lastVolume = parsed
    const last = groups[groups.length - 1]
    if (last && last.volume === volume) last.chapters.push(chapter)
    else groups.push({ volume, chapters: [chapter] })
  }
  return groups
}

export function neighborChapterNum(part: PartId, num: number, delta: -1 | 1): number | null {
  const chapters = listChapters(part)
  const index = chapters.findIndex((chapter) => chapter.num === num)
  if (index < 0) return null
  return chapters[index + delta]?.num ?? null
}

const pageMeta = new Map<string, { width: number; height: number }>()
const pageLoads = new Map<string, Promise<void>>()

export function pageAspect(url: string): number | undefined {
  const measured = pageMeta.get(url)
  if (measured?.height) return measured.width / measured.height
  return staticAspect(url)
}

function loadPage(url: string) {
  let task = pageLoads.get(url)
  if (!task) {
    task = new Promise((resolve) => {
      const img = new Image()
      img.decoding = 'async'
      const finish = () => {
        pageMeta.set(url, {
          width: img.naturalWidth || 3,
          height: img.naturalHeight || 4,
        })
        resolve()
      }
      img.onload = finish
      img.onerror = finish
      img.src = url
    })
    pageLoads.set(url, task)
  }
  return task
}

export function prefetchPages(urls: string[]) {
  for (const url of urls) void loadPage(url)
}

export function whenPagesReady(urls: string[]) {
  return Promise.all(urls.map((url) => loadPage(url)))
}

const chapterPageAt = new Map<PartId, Map<string, { id: string; page: number }>>()

function chapterPages(part: PartId) {
  let index = chapterPageAt.get(part)
  if (index) return index
  index = new Map()
  for (const chapter of CHAPTERS[part]) {
    if (chapter.num == null) continue
    const resolved = resolveRead(part, 'chapter', String(chapter.num))
    resolved?.pages.forEach((url, i) => {
      if (!index!.has(url)) index!.set(url, { id: String(chapter.num), page: i + 1 })
    })
  }
  chapterPageAt.set(part, index)
  return index
}

/** Earliest chapter page among the given images. Dual spreads open there. */
export function locateInChapter(part: PartId, urls: readonly string[]) {
  const index = chapterPages(part)
  let best: { id: string; page: number } | null = null
  for (const url of urls) {
    const hit = index.get(url)
    if (!hit) continue
    const hitNum = Number(hit.id)
    const bestNum = best ? Number(best.id) : Infinity
    if (!best || hitNum < bestNum || (hitNum === bestNum && hit.page < best.page)) best = hit
  }
  return best
}

function parsePageNum(url: string): { dir: string; page: number } | null {
  const match = url.match(/^(.*)\/(\d+)\.[^.]+$/)
  if (!match) return null
  return { dir: match[1], page: Number(match[2]) }
}

export interface ChapterSpan {
  num: number
  chapterName: string
  dir: string
  ext: string
  start: number
  end: number
  count: number
  incomplete: boolean
}

export function listChapterSpans(part: PartId): ChapterSpan[] {
  return CHAPTERS[part].map((chapter) => {
    const num = chapter.num ?? 0
    const resolved = resolveRead(part, 'chapter', String(num))
    const pages = resolved?.pages ?? []
    const first = parsePageNum(pages[0] ?? chapter.leftImageUrl ?? '')
    const last = parsePageNum(pages[pages.length - 1] ?? '') ?? first
    const ext = (pages[0] ?? chapter.leftImageUrl ?? '').match(/(\.[^.]+)$/)?.[1] ?? '.jpg'
    const sameDir =
      !!first &&
      pages.every((url) => {
        const parsed = parsePageNum(url)
        return parsed?.dir === first.dir
      })
    return {
      num,
      chapterName: chapter.chapterName ?? '',
      dir: first?.dir ?? '',
      ext,
      start: first?.page ?? 0,
      end: last?.page ?? 0,
      count: pages.length,
      incomplete: Boolean(resolved?.incomplete) || !sameDir,
    }
  })
}

function fillPagesFromNeighbors(chapters: RawChapter[], index: number): string[] | null {
  const current = chapters[index]?.leftImageUrl
  if (!current) return null
  const start = parsePageNum(current)
  if (!start) return null

  let endExclusive: number | null = null
  for (let i = index + 1; i < chapters.length; i++) {
    const nextUrl = chapters[i]?.leftImageUrl
    if (!nextUrl) continue
    const next = parsePageNum(nextUrl)
    if (!next) continue
    if (next.dir !== start.dir) break
    // Skip chapters that share the same cover page (e.g. 101/102)
    if (next.page <= start.page) continue
    endExclusive = next.page
    break
  }

  // Last chapter in a volume has no next cover — use the volume's last page.
  if (endExclusive == null) {
    const maxPage = (volumeMaxPages as Record<string, number>)[start.dir]
    if (maxPage != null && maxPage >= start.page) {
      endExclusive = maxPage + 1
    }
  }

  if (endExclusive == null || endExclusive <= start.page) return null

  const extMatch = current.match(/(\.[^.]+)$/)
  const ext = extMatch?.[1] ?? '.jpg'
  return pagesInRange(start.dir, start.page, endExclusive - 1, ext)
}

export interface ResolvedRead {
  title: string
  pages: string[]
  mode: 'single' | 'dual'
  incomplete?: boolean
  galleryIndex?: number
  galleryLength?: number
}

/** 漫画正文：只处理 source==='chapter'。图册三种来源在 `./gallery` 里解析。 */
export function resolveRead(part: PartId, source: 'chapter', id: string): ResolvedRead | null {
  const chapters = CHAPTERS[part]
  const num = Number(id)
  const index = chapters.findIndex((c) => c.num === num)
  if (index < 0) return null
  const chapter = chapters[index]
  const title = [chapter.num != null ? `第${chapter.num}话` : '', chapter.chapterName]
    .filter(Boolean)
    .join(' ')

  if (chapter.pages && chapter.pages.length > 0) {
    return { title, pages: [...chapter.pages], mode: 'single' as const }
  }

  const filled = fillPagesFromNeighbors(chapters, index)
  if (filled && filled.length > 0) {
    return { title, pages: filled, mode: 'single' as const }
  }

  return {
    title,
    pages: chapter.leftImageUrl ? [chapter.leftImageUrl] : [],
    mode: 'single' as const,
    incomplete: true,
  }
}

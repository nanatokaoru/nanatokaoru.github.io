import { ref } from 'vue'
import type { PartId } from '@/types/comic'

/**
 * 读过哪些话 / 每话读到第几页。
 *
 * 跟 `useReadingProgress` 分开：那个只记「每篇最后停在哪一话哪一页」，用来做续读；
 * 这里记的是累计状态（已读话号集合 + 每话页位），用来在 236 张目录卡上标进度。
 *
 * 存储只放话号数组和页码，160 话的量级也就几 KB，不做压缩。
 * 阈值判定放在调用方（阅读页按 80% 算），这里只管存取。
 */
const KEY = 'nanatokaoru.readmarks'
const PARTS = new Set<PartId>(['main', 'summer', 'school'])
const MAX_CHAPTERS = 500
const MAX_PAGE = 9999

const revision = ref(0)

interface RawMarks {
  read: Partial<Record<PartId, number[]>>
  pages: Partial<Record<PartId, Record<string, number>>>
}

function validChapter(num: unknown): num is number {
  return typeof num === 'number' && Number.isInteger(num) && num > 0 && num <= MAX_CHAPTERS
}

function validPage(page: unknown): page is number {
  return typeof page === 'number' && Number.isInteger(page) && page >= 1 && page <= MAX_PAGE
}

function readRaw(): RawMarks {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown
    if (!parsed || typeof parsed !== 'object') return { read: {}, pages: {} }
    const source = parsed as Partial<RawMarks>
    const read: Partial<Record<PartId, number[]>> = {}
    const pages: Partial<Record<PartId, Record<string, number>>> = {}
    for (const part of PARTS) {
      const list = source.read?.[part]
      if (Array.isArray(list)) {
        const clean = [...new Set(list.filter(validChapter))].sort((a, b) => a - b)
        if (clean.length) read[part] = clean
      }
      const table = source.pages?.[part]
      if (table && typeof table === 'object') {
        const clean: Record<string, number> = {}
        for (const [key, value] of Object.entries(table)) {
          const num = Number(key)
          if (validChapter(num) && validPage(value)) clean[String(num)] = value
        }
        if (Object.keys(clean).length) pages[part] = clean
      }
    }
    return { read, pages }
  } catch {
    return { read: {}, pages: {} }
  }
}

function writeRaw(next: RawMarks) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // 隐私模式下写不进去，静默放弃：这只是锦上添花的状态
  }
  revision.value += 1
}

export function useReadMarks() {
  function readSet(part: PartId): Set<number> {
    void revision.value
    return new Set(readRaw().read[part] ?? [])
  }

  function isRead(part: PartId, num: number): boolean {
    void revision.value
    return (readRaw().read[part] ?? []).includes(num)
  }

  function readCount(part: PartId): number {
    void revision.value
    return (readRaw().read[part] ?? []).length
  }

  function markRead(part: PartId, num: number) {
    if (!PARTS.has(part) || !validChapter(num)) return
    const raw = readRaw()
    const list = raw.read[part] ?? []
    if (list.includes(num)) return
    raw.read[part] = [...list, num].sort((a, b) => a - b)
    writeRaw(raw)
  }

  function pageOf(part: PartId, num: number): number | null {
    void revision.value
    const page = readRaw().pages[part]?.[String(num)]
    return validPage(page) ? page : null
  }

  function savePage(part: PartId, num: number, page: number) {
    if (!PARTS.has(part) || !validChapter(num) || !validPage(page)) return
    const raw = readRaw()
    const table = { ...(raw.pages[part] ?? {}) }
    if (table[String(num)] === page) return
    table[String(num)] = page
    raw.pages[part] = table
    writeRaw(raw)
  }

  function clear(part: PartId) {
    if (!PARTS.has(part)) return
    const raw = readRaw()
    delete raw.read[part]
    delete raw.pages[part]
    writeRaw(raw)
  }

  return { readSet, isRead, readCount, markRead, pageOf, savePage, clear }
}

/** 已读判定阈值：翻到这一话 80% 的页数就算读过 */
export function passReadThreshold(page: number, total: number): boolean {
  if (page <= 0 || total <= 0) return false
  return page / total >= 0.8
}

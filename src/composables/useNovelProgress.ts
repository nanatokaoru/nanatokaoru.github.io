import { computed, ref } from 'vue'
import type { PartId } from '@/types/comic'

/** 小说阅读进度：和漫画分开存，互不覆盖 */
export interface NovelSpot {
  part: PartId
  num: number
  title: string
  at: number
}

const KEY = 'nanatokaoru.novel-progress'
const PARTS = new Set<PartId>(['main', 'summer', 'school'])
const revision = ref(0)

function isSpot(value: unknown): value is NovelSpot {
  if (!value || typeof value !== 'object') return false
  const spot = value as NovelSpot
  return (
    PARTS.has(spot.part) &&
    Number.isInteger(spot.num) &&
    spot.num > 0 &&
    typeof spot.title === 'string' &&
    spot.title.length <= 80 &&
    Number.isFinite(spot.at)
  )
}

function readSpots(): Partial<Record<PartId, NovelSpot>> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown
    if (!raw || typeof raw !== 'object') return {}
    const spots: Partial<Record<PartId, NovelSpot>> = {}
    for (const value of Object.values(raw)) {
      if (isSpot(value)) spots[value.part] = value
    }
    return spots
  } catch {
    return {}
  }
}

export function useNovelProgress() {
  const latest = computed(() => {
    revision.value
    const spots = Object.values(readSpots())
    if (!spots.length) return null
    return spots.reduce((best, spot) => (spot.at > best.at ? spot : best))
  })

  function forPart(part: PartId): NovelSpot | null {
    revision.value
    return readSpots()[part] ?? null
  }

  function save(spot: NovelSpot) {
    if (!isSpot(spot)) return
    const spots = readSpots()
    const existing = spots[spot.part]
    if (existing && existing.num === spot.num) return
    spots[spot.part] = spot
    try {
      localStorage.setItem(KEY, JSON.stringify(spots))
    } catch {
      return
    }
    revision.value += 1
  }

  return { latest, forPart, save }
}

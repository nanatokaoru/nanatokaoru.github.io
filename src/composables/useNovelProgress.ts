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
/** 读过的话：一篇一列话号，只在目录里打点用，按 600 条封顶防止无限长 */
const READ_KEY = 'nanatokaoru.novel-read'
const READ_LIMIT = 600
const PARTS = new Set<PartId>(['main', 'summer', 'school'])
// 进度存在 localStorage，本身不是响应式的；写入后自增这个计数，让依赖它的 computed 重算。
// 下面几处 `void revision.value` 就是为了建立这条依赖，不是多余语句。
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

/** 读过的话号表：`篇章 → 话号数组`，脏数据直接丢掉 */
function readReadMap(): Partial<Record<PartId, number[]>> {
  try {
    const raw = JSON.parse(localStorage.getItem(READ_KEY) ?? '{}') as unknown
    if (!raw || typeof raw !== 'object') return {}
    const map: Partial<Record<PartId, number[]>> = {}
    for (const [key, value] of Object.entries(raw)) {
      if (!PARTS.has(key as PartId) || !Array.isArray(value)) continue
      const nums = value.filter(
        (item): item is number => Number.isInteger(item) && (item as number) > 0,
      )
      if (nums.length) map[key as PartId] = [...new Set(nums)].sort((a, b) => a - b)
    }
    return map
  } catch {
    return {}
  }
}

export function useNovelProgress() {
  const latest = computed(() => {
    void revision.value
    const spots = Object.values(readSpots())
    if (!spots.length) return null
    return spots.reduce((best, spot) => (spot.at > best.at ? spot : best))
  })

  function forPart(part: PartId): NovelSpot | null {
    void revision.value
    return readSpots()[part] ?? null
  }

  /** 这一篇读到过的话号，升序；没记录返回空数组 */
  function readNumbers(part: PartId): readonly number[] {
    void revision.value
    return readReadMap()[part] ?? []
  }

  /** 进过这一话就算读过：目录里打个点，卷头能显示「已读 3/9」 */
  function markRead(part: PartId, num: number) {
    if (!PARTS.has(part) || !Number.isInteger(num) || num <= 0) return
    const map = readReadMap()
    const list = map[part] ?? []
    if (list.includes(num)) return
    map[part] = [...list, num].sort((a, b) => a - b).slice(-READ_LIMIT)
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(map))
    } catch {
      return
    }
    revision.value += 1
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

  return { latest, forPart, save, readNumbers, markRead }
}

import type { GalleryKind, PartId } from '@/types/comic'

import book1Covers from '@/data/book1-covers.json'
import book2Covers from '@/data/book2-covers.json'
import book3Covers from '@/data/book3-covers.json'
import book1Pictures from '@/data/book1-pictures.json'
import book2Pictures from '@/data/book2-pictures.json'
import book3Pictures from '@/data/book3-pictures.json'
import book1Dual from '@/data/book1-dual-pictures.json'
import book2Dual from '@/data/book2-dual-pictures.json'
import book3Dual from '@/data/book3-dual-pictures.json'
import { applyDualMark, type DualItem } from './dualSpreads'
import type { ResolvedRead } from './catalog'

/**
 * 图册（封面图 / 彩图 / 双页图）的完整清单。
 *
 * 这三份 JSON 加起来 350KB（gzip 约 13KB），只有画廊页和开发时的双页标记用得上；
 * 首页、篇章页、文稿页要的张数、封面、每卷封面已经在 `catalog-meta.json` 里，
 * 所以这一整个模块只在真正需要时动态 import。
 */

export interface RawGalleryItem {
  leftImageUrl?: string
  rightImageUrl?: string
  num?: number
  pages?: string[]
}

const GALLERIES: Record<PartId, Record<GalleryKind, RawGalleryItem[]>> = {
  main: { covers: book1Covers, pictures: book1Pictures, dual: book1Dual },
  summer: { covers: book2Covers, pictures: book2Pictures, dual: book2Dual },
  school: { covers: book3Covers, pictures: book3Pictures, dual: book3Dual },
}

// 开发时保存双页标记会改写 JSON，这里接住新列表，免得整页重载
if (import.meta.hot) {
  const applyDualList = (part: PartId, items: RawGalleryItem[]) => {
    GALLERIES[part].dual = items
  }
  import.meta.hot.on('dual:updated', (data: { part?: PartId; items?: RawGalleryItem[] }) => {
    if (data?.part && Array.isArray(data.items) && data.part in GALLERIES) {
      applyDualList(data.part, data.items)
    }
  })
  import.meta.hot.accept(
    [
      '@/data/book1-dual-pictures.json',
      '@/data/book2-dual-pictures.json',
      '@/data/book3-dual-pictures.json',
    ],
    (mods) => {
      mods?.forEach((mod, i) => {
        const next = (mod as { default?: RawGalleryItem[] } | undefined)?.default
        if (Array.isArray(next)) applyDualList((['main', 'summer', 'school'] as const)[i], next)
      })
    },
  )
}

export function listGallery(part: PartId, kind: GalleryKind) {
  return GALLERIES[part][kind].map((item, index) => ({
    index,
    leftImageUrl: item.leftImageUrl ?? '',
    rightImageUrl: item.rightImageUrl,
    num: item.num,
  }))
}

/** Keep the open page's gallery list in step with a dual-page save, without reloading. */
export function commitDualMark(
  part: PartId,
  pair: { leftImageUrl: string; rightImageUrl: string },
  marked: boolean,
) {
  GALLERIES[part].dual = applyDualMark(GALLERIES[part].dual as DualItem[], pair, marked)
}

export function resolveGalleryRead(
  part: PartId,
  source: GalleryKind,
  id: string,
  label: string,
): ResolvedRead | null {
  const items = GALLERIES[part][source]
  const index = Number(id)
  if (!Number.isInteger(index) || index < 0 || index >= items.length) return null
  const item = items[index]

  if (source === 'dual') {
    const pages = [item.leftImageUrl, item.rightImageUrl].filter(Boolean) as string[]
    return {
      title: `${label} · 双页图 ${index + 1}`,
      pages,
      mode: 'dual' as const,
      galleryIndex: index,
      galleryLength: items.length,
    }
  }

  return {
    title: `${label} · ${source === 'covers' ? '封面图' : '彩图'} ${index + 1}`,
    pages: item.leftImageUrl ? [item.leftImageUrl] : [],
    mode: 'single' as const,
    galleryIndex: index,
    galleryLength: items.length,
  }
}

import map from '@/data/image-thumbs.json'
import galleryMap from '@/data/gallery-thumbs.json'
import { imageUrl } from '@/data/imageBase'

/**
 * 列表里的漫画页、封面、画廊缩略图只显示 160–200px 宽，
 * 原图是一页 250–350KB 的扫描图：篇章页 163 张铺下来是 48MB，
 * 索引页 28 张卷封面是 7MB。
 *
 * 这里统一换成构建前用 Pillow 压的 WebP：
 * - 小图位（目录卡、卷封面、续读条、双页并排）→ 360px，每张 ~30KB
 * - 大图位（特别展示、画廊单列卡）→ 720px，每张 ~70KB
 * 阅读器里整页看图仍走原图，只有列表缩略图才换。
 */
const THUMBS = map as Record<string, string>
const GALLERY = galleryMap as Record<string, string>

export function thumb(url: string | undefined): string {
  if (!url) return ''
  // 映射表里是 /thumbs/...，没有缩略图时回落到整页原图，那就得走 imageBase 的基址
  return imageUrl(THUMBS[url] ?? url)
}

/** 大图位用 720px 版；没有对应缩略图（比如单话扫描页）时回落到小图或原图 */
export function galleryThumb(url: string | undefined): string {
  if (!url) return ''
  return imageUrl(GALLERY[url] ?? THUMBS[url] ?? url)
}

/** 首页主图（Vol.1 封面）单独出一张 828 宽的版本，避免 477KB 原图当 LCP */
export const HERO_THUMB = '/thumbs/hero.webp'

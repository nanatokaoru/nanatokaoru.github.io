import map from '@/data/page-aspects.json'

/**
 * 每一页扫描图的宽高比，构建前由 `scripts/make_page_aspects.py` 离线算好。
 *
 * 阅读器必须提前知道每页的宽高比才能一次把整条带的宽度排对；以前只能靠
 * 把整话的图都下载一遍来量，一话四十多张、十几 MB。查表之后一页都不用下，
 * 数据本身 gzip 后二十来 KB。
 */
const ASPECTS = map as Record<string, Record<string, number>>
const cache = new Map<string, number | undefined>()

export function staticAspect(url: string): number | undefined {
  if (cache.has(url)) return cache.get(url)
  let value: number | undefined
  const cut = url.lastIndexOf('/')
  if (cut > 0) {
    const dir = ASPECTS[url.slice(0, cut)]
    const stem = url.slice(cut + 1).replace(/\.[^.]+$/, '')
    const ratio = dir?.[stem]
    if (ratio) value = ratio / 1000
  }
  cache.set(url, value)
  return value
}

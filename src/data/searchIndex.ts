import type { SearchDoc, SearchIndexFile } from '@/types/search'

/**
 * 搜索索引按需取：只有真的打开搜索页才下这 63KB（gzip 10KB），
 * 首屏与阅读页都不为它付代价。取过一次就复用同一个 Promise。
 * 网络失败返回 null（不是空数组），页面据此区分「没有结果」和「没取到」。
 */
let pending: Promise<SearchDoc[] | null> | null = null

export function loadSearchIndex(): Promise<SearchDoc[] | null> {
  if (pending) return pending
  const url = `${import.meta.env.BASE_URL}search-index.json`
  pending = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`search-index ${res.status}`)
      return res.json() as Promise<SearchIndexFile>
    })
    .then((file) => file.items ?? [])
    .catch((error: unknown) => {
      console.warn('[search] 索引没取到，搜索暂时不可用', error)
      // 失败不缓存，返回搜索页再点重试就能重新取
      pending = null
      return null
    })
  return pending
}

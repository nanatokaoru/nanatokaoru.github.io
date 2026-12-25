/** 站内搜索索引的条目形状，与 `scripts/make_search_index.mjs` 写出的 JSON 对应。 */
export interface SearchDoc {
  /** 分类：小说 / 漫画 / 世界观 / 角色 / 地点 */
  k: string
  /** 标题 */
  t: string
  /** 副标题（篇名、卷号、一句话说明） */
  s: string
  /** 跳转地址，站内绝对路径 */
  u: string
}

export interface SearchIndexFile {
  v: number
  generatedAt: string
  count: number
  items: SearchDoc[]
}

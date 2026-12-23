import raw from './world-analysis.json'

export interface ArticleSource {
  title: string
  url: string
  capturedAt: string
}

export interface WorldArticle {
  /** 路由 /world/article/:slug 用的标识。 */
  slug: string
  /** 文章分类，列表页显示在标题上方。 */
  kicker: string
  title: string
  summary: string
  /** 正文，轻量 Markdown 子集：## / ### / #### 标题、- 列表、1. 列表、| 表格、**加粗**。 */
  body: string
  /** 摘自哪一次对话；缺省时用全局来源。 */
  source?: ArticleSource
}

export const WORLD_ARTICLE_SOURCE = {
  url: raw.source,
  title: raw.sourceTitle,
  capturedAt: raw.capturedAt,
}

export const WORLD_ARTICLES = raw.articles as WorldArticle[]

export function findWorldArticle(slug: string): WorldArticle | undefined {
  return WORLD_ARTICLES.find((article) => article.slug === slug)
}

export function articleNeighbors(slug: string) {
  const index = WORLD_ARTICLES.findIndex((article) => article.slug === slug)
  if (index < 0) return { prev: undefined, next: undefined }
  return {
    prev: index > 0 ? WORLD_ARTICLES[index - 1] : undefined,
    next: index < WORLD_ARTICLES.length - 1 ? WORLD_ARTICLES[index + 1] : undefined,
  }
}

import raw from './world-analysis.json'

export interface ArticleSource {
  title: string
  url: string
  capturedAt: string
  /** 来源性质：对话整理（默认）或外部原文摘录。 */
  kind?: 'dialog' | 'excerpt'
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

export const WORLD_ARTICLE_SOURCE: ArticleSource = {
  url: raw.source,
  title: raw.sourceTitle,
  capturedAt: raw.capturedAt,
  kind: 'dialog',
}

export const WORLD_ARTICLES = raw.articles as WorldArticle[]

/** 列表页的分组：十二篇拆解加采访全部平铺太长，按来源收成可折叠的三组。 */
export interface WorldArticleGroup {
  label: string
  note: string
  items: { article: WorldArticle; ordinal: number }[]
}

const GROUP_BOUNDS = [
  {
    label: '第一批 · 人物、心理与叙事结构',
    note: '从整体拆解到人物心理，先把作品本身读懂。',
    start: 0,
    end: 6,
  },
  {
    label: '第二批 · 系列结构、机制与结局',
    note: '三篇章的分工、《Last Year》、更科与系列时间线。',
    start: 6,
    end: 12,
  },
  {
    label: '采访 · 作者与作品自述',
    note: '对甘詰留太本人的访谈摘录，后续采访陆续补入。',
    start: 12,
    end: Number.POSITIVE_INFINITY,
  },
]

export const WORLD_ARTICLE_GROUPS: WorldArticleGroup[] = GROUP_BOUNDS.map((bound) => {
  const slice = WORLD_ARTICLES.slice(bound.start, bound.end)
  return {
    label: bound.label,
    note: bound.note,
    items: slice.map((article, offset) => ({ article, ordinal: bound.start + offset + 1 })),
  }
}).filter((group) => group.items.length > 0)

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

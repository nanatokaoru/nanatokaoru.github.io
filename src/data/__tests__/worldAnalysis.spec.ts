import { describe, it, expect } from 'vitest'
import {
  WORLD_ARTICLE_GROUPS,
  WORLD_ARTICLES,
  WORLD_ARTICLE_SOURCE,
  articleNeighbors,
  findWorldArticle,
  hasArticleBody,
  loadArticleBody,
} from '../worldAnalysis'

describe('worldAnalysis', () => {
  it('keeps the original-work articles in reading order', () => {
    expect(WORLD_ARTICLES.map((a) => a.slug)).toEqual([
      'yuanzhu-chaijie',
      'guanxi-yanbian',
      'xinli-jiegou',
      'nana',
      'kaoru',
      'gushi-jiegou',
      'san-pianzhang',
      'last-year',
      'di4juan',
      'gengke',
      'xushi-neihe',
      'jieju-shijianxian',
      'interview-tanaka-keiichi',
      'interview-harem-24',
      'interview-ccsx-2011',
    ])
    expect(new Set(WORLD_ARTICLES.map((a) => a.slug)).size).toBe(WORLD_ARTICLES.length)
  })

  it('every article has metadata and an on-demand body', async () => {
    for (const article of WORLD_ARTICLES) {
      expect(article.title.length).toBeGreaterThan(0)
      expect(article.kicker.length).toBeGreaterThan(0)
      expect(article.summary.length).toBeGreaterThan(0)
      // 正文拆成独立文件，列表页不再下载；这里逐篇按需取来校验还在
      expect(hasArticleBody(article.slug)).toBe(true)
      const body = await loadArticleBody(article.slug)
      expect(body.length).toBeGreaterThan(500)
    }
  })

  it('caches the body once loaded', async () => {
    const first = await loadArticleBody('nana')
    const second = await loadArticleBody('nana')
    expect(second).toBe(first)
    expect(await loadArticleBody('missing')).toBe('')
  })

  it('looks articles up by slug', () => {
    expect(findWorldArticle('nana')?.title).toBe('优等生身份之下，她究竟想要什么？')
    expect(findWorldArticle('missing')).toBeUndefined()
  })

  it('walks neighbouring articles', () => {
    expect(articleNeighbors('yuanzhu-chaijie').prev).toBeUndefined()
    expect(articleNeighbors('yuanzhu-chaijie').next?.slug).toBe('guanxi-yanbian')
    expect(articleNeighbors('gushi-jiegou').next?.slug).toBe('san-pianzhang')
    expect(articleNeighbors('jieju-shijianxian').next?.slug).toBe('interview-tanaka-keiichi')
    expect(articleNeighbors('interview-tanaka-keiichi').next?.slug).toBe('interview-harem-24')
    expect(articleNeighbors('interview-harem-24').next?.slug).toBe('interview-ccsx-2011')
    expect(articleNeighbors('interview-ccsx-2011').next).toBeUndefined()
    expect(articleNeighbors('nana').prev?.slug).toBe('xinli-jiegou')
  })

  it('splits the list into collapsible groups without losing any article', () => {
    const flat = WORLD_ARTICLE_GROUPS.flatMap((group) => group.items)
    expect(flat.map((entry) => entry.article.slug)).toEqual(WORLD_ARTICLES.map((a) => a.slug))
    expect(flat.map((entry) => entry.ordinal)).toEqual(
      WORLD_ARTICLES.map((_, index) => index + 1),
    )
    expect(WORLD_ARTICLE_GROUPS).toHaveLength(3)
    expect(WORLD_ARTICLE_GROUPS[2].items.map((entry) => entry.article.slug)).toEqual([
      'interview-tanaka-keiichi',
      'interview-harem-24',
      'interview-ccsx-2011',
    ])
  })

  it('keeps interview articles citable to their own source', async () => {
    const interview = findWorldArticle('interview-tanaka-keiichi')
    expect(interview?.kicker).toBe('作者采访')
    expect(interview?.source?.url).toBe('https://booklive.jp/feature/index/id/wagakoma10')
    expect(await loadArticleBody('interview-tanaka-keiichi')).toContain('BookLive')

    const harem = findWorldArticle('interview-harem-24')
    expect(harem?.kicker).toBe('作者采访')
    expect(harem?.source?.url).toBe('https://ya-harem.com/special/?id=24')
    expect(harem?.source?.kind).toBe('excerpt')

    const ccsx = findWorldArticle('interview-ccsx-2011')
    expect(ccsx?.kicker).toBe('作者采访')
    expect(ccsx?.source?.url).toBe('https://ccsx.tw/2011/12/26/ryuta-amazume-interview/')
    expect(ccsx?.source?.kind).toBe('excerpt')
  })

  it('records where the text came from', () => {
    expect(WORLD_ARTICLE_SOURCE.url).toContain('chatgpt.com/share/')
    expect(WORLD_ARTICLE_SOURCE.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

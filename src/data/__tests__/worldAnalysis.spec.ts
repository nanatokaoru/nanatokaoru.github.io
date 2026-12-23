import { describe, it, expect } from 'vitest'
import { WORLD_ARTICLE_GROUPS, WORLD_ARTICLES, WORLD_ARTICLE_SOURCE, articleNeighbors, findWorldArticle } from '../worldAnalysis'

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
    ])
    expect(new Set(WORLD_ARTICLES.map((a) => a.slug)).size).toBe(WORLD_ARTICLES.length)
  })

  it('every article has metadata and a body', () => {
    for (const article of WORLD_ARTICLES) {
      expect(article.title.length).toBeGreaterThan(0)
      expect(article.kicker.length).toBeGreaterThan(0)
      expect(article.summary.length).toBeGreaterThan(0)
      expect(article.body.length).toBeGreaterThan(500)
    }
  })

  it('looks articles up by slug', () => {
    expect(findWorldArticle('nana')?.title).toBe('优等生身份之下，她究竟想要什么？')
    expect(findWorldArticle('missing')).toBeUndefined()
  })

  it('walks neighbouring articles', () => {
    expect(articleNeighbors('yuanzhu-chaijie').prev).toBeUndefined()
    expect(articleNeighbors('yuanzhu-chaijie').next?.slug).toBe('guanxi-yanbian')
    expect(articleNeighbors('gushi-jiegou').next?.slug).toBe('san-pianzhang')
    expect(articleNeighbors('jieju-shijianxian').next).toBeUndefined()
    expect(articleNeighbors('nana').prev?.slug).toBe('xinli-jiegou')
  })

  it('splits the list into two collapsible groups without losing any article', () => {
    const flat = WORLD_ARTICLE_GROUPS.flatMap((group) => group.items)
    expect(flat.map((entry) => entry.article.slug)).toEqual(WORLD_ARTICLES.map((a) => a.slug))
    expect(flat.map((entry) => entry.ordinal)).toEqual(
      WORLD_ARTICLES.map((_, index) => index + 1),
    )
    expect(WORLD_ARTICLE_GROUPS).toHaveLength(2)
  })

  it('records where the text came from', () => {
    expect(WORLD_ARTICLE_SOURCE.url).toContain('chatgpt.com/share/')
    expect(WORLD_ARTICLE_SOURCE.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

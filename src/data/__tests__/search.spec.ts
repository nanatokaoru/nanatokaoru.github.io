import { describe, expect, it } from 'vitest'
import { highlight, searchDocs, splitQuery } from '@/data/search'
import type { SearchDoc } from '@/types/search'

const docs: SearchDoc[] = [
  { k: '小说', t: '第1话 妄想', s: '本篇 · 第1卷 · 文稿', u: '/novel/main/1' },
  { k: '漫画', t: '第1话 妄想', s: '本篇 · 漫画', u: '/read?part=main&source=chapter&id=1' },
  { k: '小说', t: '第12话 重逢', s: '本篇 · 第3卷 · 文稿', u: '/novel/main/12' },
  { k: '角色', t: '千草奈奈', s: '角色 · 17岁 · 樱沟高中二年级A班', u: '/world?char=nana' },
  { k: '地点', t: '公园', s: '地点 · 东京 · 樱沟高中后门外那条小路尽头的社区公园', u: '/world#world-places' },
  { k: '世界观', t: '奈奈与薰的关系结构', s: '人物 · 从从属到对等', u: '/world/article/relation' },
]

describe('splitQuery', () => {
  it('按空白切词，全角空格也算分隔', () => {
    expect(splitQuery('  奈奈 妄想 ')).toEqual(['奈奈', '妄想'])
    expect(splitQuery('奈奈\u3000妄想')).toEqual(['奈奈', '妄想'])
  })

  it('空串切出空数组', () => {
    expect(splitQuery('   ')).toEqual([])
  })
})

describe('searchDocs', () => {
  it('空查询不返回任何结果', () => {
    expect(searchDocs(docs, '')).toEqual([])
    expect(searchDocs(docs, '  ')).toEqual([])
  })

  it('标题完全命中时，文字稿排在漫画前面', () => {
    const hits = searchDocs(docs, '第1话 妄想')
    expect(hits.map((hit) => hit.k)).toEqual(['小说', '漫画'])
  })

  it('只输话号也能命中话名', () => {
    const hits = searchDocs(docs, '12')
    expect(hits).toHaveLength(1)
    expect(hits[0].u).toBe('/novel/main/12')
  })

  it('副标题里的内容也算命中，但排在标题命中之后', () => {
    const hits = searchDocs(docs, '樱沟高中')
    expect(hits.map((hit) => hit.t)).toEqual(['千草奈奈', '公园'])
  })

  it('多个词必须都能对上（AND）', () => {
    expect(searchDocs(docs, '奈奈 妄想')).toEqual([])
    const hits = searchDocs(docs, '奈奈 17岁')
    expect(hits.map((hit) => hit.t)).toEqual(['千草奈奈'])
  })

  it('同一个词在标题里越靠前，排得越前', () => {
    const hits = searchDocs(docs, '奈奈')
    // 千草奈奈 以「奈奈」结尾，第12话 重逢 不含；关系结构那篇以「奈奈」开头
    expect(hits[0].t).toBe('奈奈与薰的关系结构')
  })

  it('分类筛选生效', () => {    const hits = searchDocs(docs, '奈奈', { kinds: ['世界观'] })
    expect(hits.map((hit) => hit.u)).toEqual(['/world/article/relation'])
  })

  it('limit 截断结果', () => {
    expect(searchDocs(docs, '奈奈', { limit: 1 })).toHaveLength(1)
  })
})

describe('highlight', () => {
  it('把命中片段切出来', () => {
    expect(highlight('千草奈奈', '奈奈')).toEqual([
      { text: '千草', hit: false },
      { text: '奈奈', hit: true },
    ])
  })

  it('同一个词出现两次都标记', () => {
    const segments = highlight('奈奈与薰：奈奈的夏天', '奈奈')
    expect(segments.filter((seg) => seg.hit)).toHaveLength(2)
    expect(segments.map((seg) => seg.text).join('')).toBe('奈奈与薰：奈奈的夏天')
  })

  it('没有查询词时整段不标记', () => {
    expect(highlight('妄想', '  ')).toEqual([{ text: '妄想', hit: false }])
  })

  it('英文忽略大小写', () => {
    const segments = highlight('Last Year', 'last')
    expect(segments[0]).toEqual({ text: 'Last', hit: true })
  })

  it('拼回去跟原文一致', () => {
    for (const query of ['奈', '妄想', ''] ) {
      expect(highlight('第1话 妄想', query).map((seg) => seg.text).join('')).toBe('第1话 妄想')
    }
  })
})

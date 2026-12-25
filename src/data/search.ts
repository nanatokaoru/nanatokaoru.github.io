import type { SearchDoc } from '@/types/search'

/**
 * 站内搜索的打分与高亮。逻辑与取数分开，这里不碰网络，方便单测。
 *
 * 索引只有 538 条（话名、文章标题、角色/地点名），量级小到可以每次输入全量扫一遍，
 * 所以不引 fuzzy 库：中文用不到拼音近似，直接做子串命中即可。
 */

const KIND_ORDER = ['小说', '漫画', '世界观', '角色', '地点']

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
}

export function splitQuery(query: string): string[] {
  return query.trim().split(/[\s\u3000]+/).filter(Boolean)
}

function scoreOne(doc: SearchDoc, tokens: readonly string[]): number {
  const title = normalize(doc.t)
  const sub = normalize(doc.s)
  let total = 0
  for (const token of tokens) {
    const needle = normalize(token)
    if (!needle) continue
    if (title === needle) total += 1000
    else if (title.startsWith(needle)) total += 320
    else if (title.includes(needle)) {
      total += 180
      // 同一个词靠前的更贴题：「奈奈的生日」排在「第62话 踏践奈奈」前面
      total += Math.max(0, 40 - title.indexOf(needle) * 4)
    } else if (sub.includes(needle)) total += 60
    // 一个词在标题和副标题都没出现，整条不算命中
    else return 0
  }
  return total
}

export function searchDocs(
  docs: readonly SearchDoc[],
  query: string,
  options: { kinds?: readonly string[]; limit?: number } = {},
): SearchDoc[] {
  const tokens = splitQuery(query)
  if (!tokens.length) return []
  const wanted = options.kinds?.length ? new Set(options.kinds) : null
  const limit = options.limit ?? 80

  const hits: { doc: SearchDoc; score: number }[] = []
  for (const doc of docs) {
    if (wanted && !wanted.has(doc.k)) continue
    const score = scoreOne(doc, tokens)
    if (score > 0) hits.push({ doc, score })
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    const kindDiff = KIND_ORDER.indexOf(a.doc.k) - KIND_ORDER.indexOf(b.doc.k)
    if (kindDiff !== 0) return kindDiff
    return a.doc.t.length - b.doc.t.length || a.doc.u.localeCompare(b.doc.u)
  })

  return hits.slice(0, limit).map((hit) => hit.doc)
}

export interface Segment {
  text: string
  hit: boolean
}

/** 把标题按查询词切成「命中 / 未命中」片段，供模板用 <mark> 包起来。 */
export function highlight(text: string, query: string): Segment[] {
  const tokens = splitQuery(query).map((token) => token.toLowerCase()).filter(Boolean)
  if (!tokens.length) return [{ text, hit: false }]

  // 用原始大小写的下标切，避免 normalize 后长度变化导致错位；
  // 查询词统一小写，逐个找子串（中文大小写相同，英文忽略大小写即可）。
  const lower = text.toLowerCase()
  const marks: boolean[] = Array.from({ length: text.length }, () => false)
  for (const token of tokens) {
    const needle = token.toLowerCase()
    let from = 0
    for (;;) {
      const at = lower.indexOf(needle, from)
      if (at < 0) break
      for (let i = at; i < at + needle.length; i++) marks[i] = true
      from = at + Math.max(1, needle.length)
    }
  }

  const segments: Segment[] = []
  for (let i = 0; i < text.length; i++) {
    const hit = marks[i]
    const last = segments[segments.length - 1]
    if (last && last.hit === hit) last.text += text[i]
    else segments.push({ text: text[i], hit })
  }
  return segments
}

export const SEARCH_KINDS = KIND_ORDER

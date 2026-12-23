export type Span =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'cite'; text: string }
  | { kind: 'link'; text: string; href: string }

export type ListItem = { spans: Span[]; desc: Span[] | null }

/** 行内语法：**加粗**、<cite>来源标</cite>、[文字](链接) */
export function parseInline(text: string): Span[] {
  const spans: Span[] = []
  const pattern = /\*\*(.+?)\*\*|<cite>(.+?)<\/cite>|\[([^\]]+)\]\(([^)\s]+)\)/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) spans.push({ kind: 'text', text: text.slice(last, match.index) })
    if (match[1] !== undefined) spans.push({ kind: 'bold', text: match[1] })
    else if (match[2] !== undefined) spans.push({ kind: 'cite', text: match[2].trim() })
    else spans.push({ kind: 'link', text: match[3], href: match[4] })
    last = match.index + match[0].length
  }
  if (last < text.length) spans.push({ kind: 'text', text: text.slice(last) })
  return spans.length > 0 ? spans : [{ kind: 'text', text }]
}

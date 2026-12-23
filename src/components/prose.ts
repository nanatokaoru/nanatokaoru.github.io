/**
 * 世界观正文的轻量 Markdown 解析。
 *
 * 只认站点真正用到的子集：`##`/`###`/`####` 标题（可带 `{#anchor}`）、`-` 与 `1.` 列表、
 * `|` 表格、`**加粗**`、`[文字](链接)`、`<cite>来源标</cite>`、`![图注](路径){宽}` 配图、
 * `※` 开头的脚注行、`:::panel … :::` 面板块、`:::profile … :::` 资料栏。
 * 正文来自原访谈页与对话记录的誊录，不需要完整 Markdown 解析器。
 *
 * 渲染在 `ProseContent.vue`，章节锚点与目录也在这里生成，二者必须共用同一份解析结果。
 */
export type Span =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'cite'; text: string }
  | { kind: 'link'; text: string; href: string }

export type ListItem = { spans: Span[]; desc: Span[] | null }

export type Block =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string; id: string; anchor?: string }
  | { kind: 'paragraph'; spans: Span[] }
  | { kind: 'list'; ordered: boolean; items: ListItem[] }
  | { kind: 'table'; header: string[]; rows: string[][] }
  | { kind: 'panel'; groups: Block[][] }
  | { kind: 'profile'; variant: 'framed' | 'plain'; segments: ProfileSeg[] }
  | { kind: 'figure'; src: string; caption: string; width?: number }
  | { kind: 'note'; spans: Span[] }

export type ProfileSeg = {
  label?: string
  name?: string
  image?: string
  width?: number
  paragraphs: string[]
}

export type OutlineItem = { level: 2 | 3 | 4; text: string; id: string }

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

function splitRow(line: string): string[] {
  return line
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function parsePanel(lines: string[]): Block {
  const chunks: string[][] = []
  let current: string[] = []
  for (const raw of lines) {
    if (raw.trim() === '<<ARROW>>') {
      chunks.push(current)
      current = []
      continue
    }
    current.push(raw)
  }
  chunks.push(current)
  const groups = chunks.map((chunk) => parseLines(chunk)).filter((group) => group.length > 0)
  return { kind: 'panel', groups }
}

/**
 * `:::profile … :::` 人物／作品资料栏（复刻原页 prf_box）。
 * 块内每段用 `---` 分隔；段内 `label:` / `name:` / `image:` / `width:` 是元信息，其余行是正文。
 */
function parseProfile(inner: string[], variant: 'framed' | 'plain'): Block {
  const chunks: string[][] = [[]]
  for (const raw of inner) {
    if (raw.trim() === '---') {
      chunks.push([])
      continue
    }
    chunks[chunks.length - 1].push(raw)
  }
  const segments: ProfileSeg[] = []
  for (const chunk of chunks) {
    const seg: ProfileSeg = { paragraphs: [] }
    for (const raw of chunk) {
      const line = raw.trim()
      if (!line) continue
      const meta = /^(label|name|image|width|variant):\s*(.+)$/.exec(line)
      if (meta) {
        const value = meta[2].trim()
        if (meta[1] === 'label') seg.label = value
        else if (meta[1] === 'name') seg.name = value
        else if (meta[1] === 'image') seg.image = value
        else if (meta[1] === 'width') seg.width = Number(value) || undefined
        continue
      }
      seg.paragraphs.push(line)
    }
    if (seg.label || seg.name || seg.image || seg.paragraphs.length > 0) segments.push(seg)
  }
  return { kind: 'profile', variant, segments }
}

function parseLines(lines: string[]): Block[] {
  const blocks: Block[] = []
  let headingCount = 0

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const trimmed = line.trim()
    if (!trimmed) continue

    if (trimmed === ':::panel') {
      const inner: string[] = []
      i += 1
      while (i < lines.length && lines[i].trim() !== ':::') {
        inner.push(lines[i])
        i += 1
      }
      blocks.push(parsePanel(inner))
      continue
    }

    if (trimmed === ':::profile' || trimmed === ':::profile plain') {
      const inner: string[] = []
      i += 1
      while (i < lines.length && lines[i].trim() !== ':::') {
        inner.push(lines[i])
        i += 1
      }
      blocks.push(parseProfile(inner, trimmed === ':::profile plain' ? 'plain' : 'framed'))
      continue
    }

    const heading = /^(#{2,4})\s+(.*)$/.exec(trimmed)
    if (heading) {
      const level = heading[1].length as 2 | 3 | 4
      // 标题末尾可用 {#anchor} 指定锚点，供正文里的「回到目录」跳转
      let text = heading[2].trim()
      let anchor: string | undefined
      const anchorMatch = /\s*\{#([A-Za-z0-9_-]+)\}$/.exec(text)
      if (anchorMatch) {
        anchor = anchorMatch[1]
        text = text.slice(0, anchorMatch.index).trim()
      }
      headingCount += 1
      blocks.push({
        kind: 'heading',
        level,
        text,
        anchor,
        // 没写锚点的标题自动拿一个稳定 id，目录与正文共用
        id: anchor ?? `sec-${headingCount}`,
      })
      continue
    }

    // 原文里插在问答之间的图片：图注留空则只出图；行尾 {240} 限定最大宽度
    const figure = /^!\[([^\]]*)\]\(([^)\s]+)\)(?:\{(\d+)\})?$/.exec(trimmed)
    if (figure) {
      blocks.push({
        kind: 'figure',
        src: figure[2],
        caption: figure[1].trim(),
        width: figure[3] ? Number(figure[3]) : undefined,
      })
      continue
    }

    // 原文正文里的 ※ 脚注：小字说明，紧跟在被注的段落后面
    if (trimmed.startsWith('※')) {
      blocks.push({ kind: 'note', spans: parseInline(trimmed) })
      continue
    }

    if (trimmed.startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitRow(lines[i].trim()))
        i += 1
      }
      i -= 1
      const isDivider = (row: string[]) => row.every((cell) => /^:?-{2,}:?$/.test(cell))
      const body = rows.filter((row) => !isDivider(row))
      if (body.length > 0) {
        blocks.push({ kind: 'table', header: body[0], rows: body.slice(1) })
      }
      continue
    }

    const bullet = /^[-*]\s+(.*)$/.exec(trimmed)
    const ordered = /^(\d+)\.\s+(.*)$/.exec(trimmed)
    if (bullet || ordered) {
      const isOrdered = Boolean(ordered)
      const items: ListItem[] = []
      while (i < lines.length) {
        const next = lines[i].trim()
        const b = /^[-*]\s+(.*)$/.exec(next)
        const o = /^\d+\.\s+(.*)$/.exec(next)
        const head = isOrdered ? o : b
        if (!head) break
        const descLines: string[] = []
        i += 1
        while (i < lines.length && /^\s{2,}\S/.test(lines[i])) {
          descLines.push(lines[i].trim())
          i += 1
        }
        items.push({
          spans: parseInline(head[1].trim()),
          desc: descLines.length > 0 ? parseInline(descLines.join('')) : null,
        })
      }
      i -= 1
      blocks.push({ kind: 'list', ordered: isOrdered, items })
      continue
    }

    const paragraph: string[] = [trimmed]
    while (i + 1 < lines.length) {
      const next = lines[i + 1].trim()
      if (
        !next ||
        next.startsWith(':::') ||
        next.startsWith('|') ||
        /^#{2,4}\s/.test(next) ||
        /^!\[/.test(next) ||
        next.startsWith('※') ||
        /^[-*]\s/.test(next) ||
        /^\d+\.\s/.test(next)
      ) {
        break
      }
      paragraph.push(next)
      i += 1
    }
    blocks.push({ kind: 'paragraph', spans: parseInline(paragraph.join('')) })
  }

  return blocks
}

/** 把正文源码解析成渲染块（ProseContent 与目录共用） */
export function parseProse(source: string): Block[] {
  return parseLines(source.replace(/\r\n/g, '\n').split('\n'))
}

/** 取可跳转的章节标题，用于文章页目录 */
export function outlineOf(blocks: Block[], maxLevel: 2 | 3 | 4 = 3): OutlineItem[] {
  return blocks.flatMap((block) =>
    block.kind === 'heading' && block.level <= maxLevel
      ? [{ level: block.level, text: block.text, id: block.id }]
      : [],
  )
}

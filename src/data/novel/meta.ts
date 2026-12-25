/**
 * 文稿源文件的解析：构建期插件（生成话号/卷/标题/字数清单）和运行时的
 * 正文加载共用这一份，避免两边口径不一致。
 *
 * 文件格式：`---` 包住的极简 front matter（num / volume / title），
 * 之后是正文，段落之间用一个空行分隔。
 */
export interface ChapterFrontMatter {
  volume: number
  title: string
  /** 正文汉字数（不含标点空白） */
  chars: number
}

export interface ChapterSource {
  meta: ChapterFrontMatter
  paragraphs: string[]
}

function toInt(raw: string | undefined): number | null {
  if (!raw) return null
  const n = Number(raw.trim())
  return Number.isInteger(n) ? n : null
}

export function parseChapterSource(raw: string): ChapterSource {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  let title = ''
  let volume = 1
  let bodyStart = 0

  if (lines[0]?.trim() === '---') {
    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i]
      if (line.trim() === '---') {
        bodyStart = i + 1
        break
      }
      const [key, ...rest] = line.split(':')
      const value = rest.join(':').trim().replace(/^["']|["']$/g, '')
      if (key?.trim() === 'title') title = value
      if (key?.trim() === 'volume') volume = toInt(value) ?? 1
    }
  }

  const paragraphs = lines
    .slice(bodyStart)
    .join('\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)

  const chars = paragraphs.reduce(
    (sum, text) => sum + (text.match(/[\u3400-\u9fff]/g)?.length ?? 0),
    0,
  )

  return { meta: { volume, title, chars }, paragraphs }
}

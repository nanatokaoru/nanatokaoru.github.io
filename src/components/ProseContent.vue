<script setup lang="ts">
import { computed } from 'vue'

/**
 * 轻量 Markdown 渲染：只认 ## / ### / #### 标题、- 列表、1. 列表、| 表格、**加粗**。
 * 世界观拆解正文来自手工整理的纯文本，不需要完整 Markdown 解析器。
 */
type Inline = { bold: boolean; text: string }
type Block =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; inline: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'table'; header: string[]; rows: string[][] }

const props = defineProps<{ text: string }>()

function parseInline(text: string): Inline[] {
  const parts: Inline[] = []
  const pattern = /\*\*(.+?)\*\*/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push({ bold: false, text: text.slice(last, match.index) })
    parts.push({ bold: true, text: match[1] })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ bold: false, text: text.slice(last) })
  return parts.length > 0 ? parts : [{ bold: false, text }]
}

function splitRow(line: string): string[] {
  return line
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function parse(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const trimmed = line.trim()
    if (!trimmed) continue

    const heading = /^(#{2,4})\s+(.*)$/.exec(trimmed)
    if (heading) {
      const level = heading[1].length as 2 | 3 | 4
      blocks.push({ kind: 'heading', level, text: heading[2].trim() })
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
      const items: Inline[][] = []
      while (i < lines.length) {
        const next = lines[i].trim()
        const b = /^[-*]\s+(.*)$/.exec(next)
        const o = /^\d+\.\s+(.*)$/.exec(next)
        if (isOrdered ? o : b) {
          const content = isOrdered ? o![1] : b![1]
          items.push(parseInline(content.trim()))
          i += 1
          continue
        }
        break
      }
      i -= 1
      blocks.push({ kind: 'list', ordered: isOrdered, items })
      continue
    }

    const paragraph: string[] = [trimmed]
    while (i + 1 < lines.length) {
      const next = lines[i + 1].trim()
      if (!next || next.startsWith('|') || /^#{2,4}\s/.test(next) || /^[-*]\s/.test(next) || /^\d+\.\s/.test(next)) {
        break
      }
      paragraph.push(next)
      i += 1
    }
    blocks.push({ kind: 'paragraph', inline: parseInline(paragraph.join('')) })
  }

  return blocks
}

const blocks = computed(() => parse(props.text))
</script>

<template>
  <div class="prose">
    <template v-for="(block, index) in blocks" :key="index">
      <h3 v-if="block.kind === 'heading' && block.level === 2" class="prose-h2 display-title">
        {{ block.text }}
      </h3>
      <h4 v-else-if="block.kind === 'heading' && block.level === 3" class="prose-h3">
        {{ block.text }}
      </h4>
      <h5 v-else-if="block.kind === 'heading'" class="prose-h4">
        {{ block.text }}
      </h5>

      <p v-else-if="block.kind === 'paragraph'" class="prose-p">
        <template v-for="(part, partIndex) in block.inline" :key="partIndex">
          <strong v-if="part.bold">{{ part.text }}</strong>
          <template v-else>{{ part.text }}</template>
        </template>
      </p>

      <ul v-else-if="block.kind === 'list' && !block.ordered" class="prose-list">
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
          <template v-for="(part, partIndex) in item" :key="partIndex">
            <strong v-if="part.bold">{{ part.text }}</strong>
            <template v-else>{{ part.text }}</template>
          </template>
        </li>
      </ul>

      <ol v-else-if="block.kind === 'list'" class="prose-list">
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
          <template v-for="(part, partIndex) in item" :key="partIndex">
            <strong v-if="part.bold">{{ part.text }}</strong>
            <template v-else>{{ part.text }}</template>
          </template>
        </li>
      </ol>

      <div v-else-if="block.kind === 'table'" class="prose-table-wrap">
        <table class="prose-table">
          <thead>
            <tr>
              <th v-for="(cell, cellIndex) in block.header" :key="cellIndex">{{ cell }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex">
              <td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<style scoped>
.prose {
  font-size: 15px;
  line-height: 1.85;
  color: var(--color-text);
}

/* 一级小标题：左边一条粉线做分段，和站内 .section-title 的字形一致 */
.prose-h2 {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.45;
  margin: 38px 0 12px;
  padding-left: 12px;
  border-left: 3px solid var(--color-accent);
  text-wrap: balance;
}

.prose-h2:first-child {
  margin-top: 0;
}

/* 二级小标题：同字体系，比正文重一档 */
.prose-h3 {
  font-family: var(--font-display);
  font-size: 16.5px;
  font-weight: 700;
  line-height: 1.5;
  margin: 26px 0 8px;
  color: var(--color-text);
  text-wrap: balance;
}

/* 三级小标题：当成文内标签，弱化处理 */
.prose-h4 {
  font-size: 13px;
  letter-spacing: 0.04em;
  margin: 20px 0 6px;
  color: var(--color-muted);
}

.prose-p {
  margin: 0 0 13px;
}

.prose-h2 + .prose-p,
.prose-h3 + .prose-p,
.prose-h4 + .prose-p {
  margin-top: 0;
}

.prose-p strong,
.prose-list strong {
  color: var(--color-accent);
  font-weight: 600;
}

.prose-list {
  margin: 0 0 15px;
  padding-left: 1.25em;
  display: grid;
  gap: 5px;
}

.prose-list li::marker {
  color: var(--color-accent);
}

.prose-table-wrap {
  margin: 16px 0 22px;
  overflow-x: auto;
  background: var(--color-surface);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-card);
}

.prose-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
  line-height: 1.7;
}

.prose-table th,
.prose-table td {
  padding: 10px 14px;
  text-align: left;
  border-bottom: 1px solid var(--color-frame);
  vertical-align: top;
}

.prose-table th {
  background: var(--color-frame);
  color: var(--color-muted);
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.prose-table tr:last-child td {
  border-bottom: none;
}

@media (max-width: 720px) {
  .prose {
    font-size: 14.5px;
    line-height: 1.8;
  }

  .prose-h2 {
    font-size: 18px;
    margin-top: 30px;
    padding-left: 10px;
  }

  .prose-h3 {
    font-size: 16px;
    margin-top: 22px;
  }

  .prose-table {
    font-size: 13px;
  }

  .prose-table th,
  .prose-table td {
    padding: 8px 10px;
  }
}
</style>

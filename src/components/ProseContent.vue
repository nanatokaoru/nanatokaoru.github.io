<script setup lang="ts">
import { computed } from 'vue'
import ProseList from './ProseList.vue'
import { parseInline, type Span, type ListItem } from './prose'

/**
 * 轻量 Markdown 渲染：只认 ## / ### / #### 标题、- 列表、1. 列表、| 表格、**加粗**、
 * [文字](链接)、<cite>来源标</cite>，以及 :::panel … ::: 面板块（块内 <<ARROW>> 表示向下的流程箭头）。
 * 世界观拆解正文来自原对话的整理誊录，不需要完整 Markdown 解析器。
 */
type Block =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; spans: Span[] }
  | { kind: 'list'; ordered: boolean; items: ListItem[] }
  | { kind: 'table'; header: string[]; rows: string[][] }
  | { kind: 'panel'; groups: Block[][] }

const props = defineProps<{ text: string }>()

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

function parse(source: string): Block[] {
  return parseLines(source.replace(/\r\n/g, '\n').split('\n'))
}

function parseLines(lines: string[]): Block[] {
  const blocks: Block[] = []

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
        next === ':::panel' ||
        next.startsWith('|') ||
        /^#{2,4}\s/.test(next) ||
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
        <template v-for="(part, partIndex) in block.spans" :key="partIndex">
          <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
          <span v-else-if="part.kind === 'cite'" class="prose-cite">{{ part.text }}</span>
          <a
            v-else-if="part.kind === 'link'"
            class="prose-link"
            :href="part.href"
            target="_blank"
            rel="noopener noreferrer"
            >{{ part.text }}</a
          >
          <template v-else>{{ part.text }}</template>
        </template>
      </p>

      <!-- 原文里的边框面板：分层、流程一类内容，层与层之间用向下箭头连接 -->
      <div v-else-if="block.kind === 'panel'" class="prose-panel">
        <template v-for="(group, groupIndex) in block.groups" :key="groupIndex">
          <div v-if="groupIndex > 0" class="panel-arrow" aria-hidden="true">↓</div>
          <div class="panel-seg">
            <template v-for="(inner, innerIndex) in group" :key="innerIndex">
              <p v-if="inner.kind === 'paragraph'" :class="innerIndex === 0 ? 'panel-title' : 'panel-line'">
                <template v-for="(part, partIndex) in inner.spans" :key="partIndex">
                  <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
                  <span v-else-if="part.kind === 'cite'" class="prose-cite">{{ part.text }}</span>
                  <a
                    v-else-if="part.kind === 'link'"
                    class="prose-link"
                    :href="part.href"
                    target="_blank"
                    rel="noopener noreferrer"
                    >{{ part.text }}</a
                  >
                  <template v-else>{{ part.text }}</template>
                </template>
              </p>
              <ProseList
                v-else-if="inner.kind === 'list'"
                :ordered="inner.ordered"
                :items="inner.items"
                class="panel-list"
              />
            </template>
          </div>
        </template>
      </div>

      <ProseList
        v-else-if="block.kind === 'list'"
        :ordered="block.ordered"
        :items="block.items"
      />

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
  /* 不用 balance：宽屏够一行，窄屏要先把第一行排满，避免长标题被「均衡」成两行 */
  text-wrap: pretty;
  /* 中文按词组断行，优先在标点/词组边界折行，而不是把词切成两半 */
  word-break: auto-phrase;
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
  text-wrap: pretty;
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

.prose-p strong {
  color: var(--color-accent);
  font-weight: 600;
}

/* 原文行尾的书店来源小标，做成浅色胶囊 */
.prose-cite {
  display: inline-block;
  max-width: 100%;
  margin: 0 3px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--color-frame);
  color: var(--color-muted);
  font-size: 11.5px;
  line-height: 18px;
  vertical-align: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prose-link {
  color: var(--color-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* 边框面板 */
.prose-panel {
  margin: 18px 0 22px;
  padding: 18px 20px 16px;
  border: 1px solid #f0dfe6;
  border-radius: var(--radius-card);
  background: var(--color-surface);
  box-shadow: 0 2px 10px rgba(59, 42, 51, 0.04);
}

.panel-arrow {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  margin: 12px auto;
  border: 1px solid #eddfe5;
  border-radius: 7px;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1;
}

.panel-title {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
  font-weight: 600;
  color: var(--color-text);
}

.panel-title strong {
  color: var(--color-text);
  font-weight: 600;
}

.panel-line {
  margin: 4px 0 0;
  font-size: 14px;
  line-height: 1.8;
  color: var(--color-text);
}

/* 面板里独占一行的加粗短句，当成小标签排，和前一条留出呼吸 */
.panel-line > strong:only-child {
  display: block;
  margin-top: 8px;
  color: var(--color-text);
}

.panel-list {
  margin-top: 8px;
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
    font-size: 17px;
    margin-top: 30px;
    padding-left: 10px;
    /* 中文按词组断行，避免长标题在词中间被切开（如「世界/观」） */
    word-break: auto-phrase;
  }

  .prose-h3 {
    font-size: 16px;
    margin-top: 22px;
  }

  .prose-panel {
    padding: 16px 14px 14px;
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

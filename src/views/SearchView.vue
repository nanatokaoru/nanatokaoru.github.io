<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BackLink from '@/components/BackLink.vue'
import { SEARCH_KINDS, highlight, searchDocs } from '@/data/search'
import { loadSearchIndex } from '@/data/searchIndex'
import { useReadMarks } from '@/composables/useReadMarks'
import type { SearchDoc } from '@/types/search'
import type { PartId } from '@/types/comic'

/**
 * 站内搜索页。
 *
 * 索引是构建期生成的 static 文件（538 条 / 63KB，gzip 10KB），进页面才取，
 * 取到后全量在内存里做子串匹配——量级小，不引 fuzzy 库，也不上服务端。
 * 查询词同步到 `?q=`，这样刷新、后退、分享都还能回到同一份结果。
 */
const route = useRoute()
const router = useRouter()

const query = ref(String(route.query.q ?? ''))
const kind = ref('全部')
const docs = ref<SearchDoc[]>([])
const loading = ref(true)
const failed = ref(false)
const input = ref<HTMLInputElement | null>(null)

const KINDS = ['全部', ...SEARCH_KINDS]

const hits = computed(() =>
  searchDocs(docs.value, query.value, {
    kinds: kind.value === '全部' ? undefined : [kind.value],
  }),
)

/**
 * 命中一次最多几百条，全量铺成卡片的话首屏 DOM 太重、手机滑起来发涩。
 * 先给 60 条，剩下的按需展开；换词或换分类就收回第一批。
 */
const PAGE_SIZE = 60
const visibleCount = ref(PAGE_SIZE)
const shownHits = computed(() => hits.value.slice(0, visibleCount.value))
const remaining = computed(() => Math.max(0, hits.value.length - shownHits.value.length))

watch([query, kind], () => {
  visibleCount.value = PAGE_SIZE
})

function showMore() {
  visibleCount.value += PAGE_SIZE
}

/**
 * 命中条目如果指向某一话（漫画 `/read?part&source=chapter&id`、文稿 `/novel/:part/:id`），
 * 就从地址里把「哪篇 + 第几话」取出来，好标已读；其它分类一律不标。
 */
const marks = useReadMarks()
const PARTS: PartId[] = ['main', 'summer', 'school']

function chapterOf(url: string): { part: PartId; num: number } | null {
  const at = url.indexOf('?')
  if (url.startsWith('/read?') && at >= 0) {
    const query = new URLSearchParams(url.slice(at + 1))
    if (query.get('source') !== 'chapter') return null
    const part = query.get('part') as PartId | null
    const num = Number(query.get('id'))
    if (!part || !PARTS.includes(part) || !Number.isInteger(num) || num <= 0) return null
    return { part, num }
  }
  const novel = /^\/novel\/([a-z]+)\/(\d+)$/.exec(url)
  if (novel) {
    const part = novel[1] as PartId
    if (!PARTS.includes(part)) return null
    return { part, num: Number(novel[2]) }
  }
  return null
}

function isReadHit(url: string): boolean {
  const chapter = chapterOf(url)
  return chapter ? marks.isRead(chapter.part, chapter.num) : false
}

/** 每个分类有多少条命中，用来标在筛选条上；0 条的置灰不可点。 */
const kindCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const doc of searchDocs(docs.value, query.value, { limit: Number.MAX_SAFE_INTEGER })) {
    counts[doc.k] = (counts[doc.k] ?? 0) + 1
  }
  return counts
})

const examples = ['妄想', '奈奈', '第 12 话', '世界观']

async function fetchIndex() {
  loading.value = true
  failed.value = false
  const items = await loadSearchIndex()
  failed.value = items === null
  docs.value = items ?? []
  loading.value = false
}

function retry() {
  void fetchIndex()
}

onMounted(() => {
  void fetchIndex()
  // 手机上自动聚焦会把软键盘顶起来，桌面才抢焦点
  if (window.matchMedia('(min-width: 801px)').matches) input.value?.focus()
})

/** 输入即写回 URL，但不进历史栈，避免每敲一个字多一条返回记录。 */
let syncTimer: number | undefined
watch(query, (value) => {
  window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    const next = { ...route.query }
    if (value.trim()) next.q = value.trim()
    else delete next.q
    void router.replace({ query: next })
  }, 220)
})

onBeforeUnmount(() => window.clearTimeout(syncTimer))

function pickExample(text: string) {
  query.value = text
  input.value?.focus()
}

/** Esc：有词先清词，空着就退回上一页；输入框里还有词时按 Esc 不清空是常见预期。 */
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    if (query.value) query.value = ''
    else router.back()
  }
}

/** 结果之间用 ↑↓ 移动焦点，Enter 由链接自身处理。 */
function moveFocus(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const links = Array.from(
    (event.currentTarget as HTMLElement).querySelectorAll<HTMLAnchorElement>('.hit'),
  )
  if (!links.length) return
  const current = links.indexOf(document.activeElement as HTMLAnchorElement)
  const next =
    event.key === 'ArrowDown'
      ? links[Math.min(links.length - 1, current + 1)]
      : links[Math.max(0, current - 1)]
  if (next) {
    event.preventDefault()
    next.focus()
  }
}
</script>

<template>
  <div class="search-page">
    <header class="search-bar">
      <div class="search-bar-inner">
        <BackLink variant="icon" :to="{ name: 'home' }" label="返回专题" />
        <label class="field">
          <svg class="field-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <circle cx="7" cy="7" r="4.6" />
            <path d="M10.4 10.4 14 14" />
          </svg>
          <input
            ref="input"
            v-model="query"
            class="field-input"
            type="search"
            inputmode="search"
            autocomplete="off"
            spellcheck="false"
            placeholder="搜话名、角色、地点、世界观"
            aria-label="站内搜索"
            @keydown="onKeydown"
          />
          <button
            v-if="query"
            class="field-clear"
            type="button"
            aria-label="清空搜索词"
            @click="query = ''"
          >
            ×
          </button>
        </label>
      </div>
    </header>

    <main class="search-main">
      <nav class="kinds" aria-label="按分类筛选">
        <button
          v-for="item in KINDS"
          :key="item"
          class="kind"
          type="button"
          :class="{ 'is-on': kind === item }"
          :aria-pressed="kind === item"
          :disabled="item !== '全部' && !kindCounts[item]"
          @click="kind = item"
        >
          {{ item }}
          <span v-if="item !== '全部' && kindCounts[item]" class="kind-count">
            {{ kindCounts[item] }}
          </span>
        </button>
      </nav>

      <p v-if="loading" class="hint muted">正在取索引…</p>

      <p v-else-if="failed" class="hint">
        索引没取到，可能是网络问题。
        <button class="link-btn" type="button" @click="retry">重试</button>
      </p>

      <template v-else-if="!query.trim()">
        <p class="hint muted">
          站内共 {{ docs.length }} 条可搜条目：236 话文稿与 236 话漫画、15 篇世界观分析、31 位角色、20 处地点。
        </p>
        <p class="hint muted">试搜：</p>
        <div class="examples">
          <button
            v-for="item in examples"
            :key="item"
            class="example"
            type="button"
            @click="pickExample(item)"
          >
            {{ item }}
          </button>
        </div>
        <p class="tip muted">桌面端按 Ctrl / ⌘ + K 可以直接打开这一页。</p>
      </template>

      <template v-else>
        <p class="hint muted">
          {{ hits.length ? `找到 ${hits.length} 条` : '没有符合的条目' }}
        </p>

        <ul v-if="hits.length" class="hits" @keydown="moveFocus">
          <li v-for="hit in shownHits" :key="`${hit.k}-${hit.u}`">
            <RouterLink class="hit" :to="hit.u">
              <span class="hit-kind">{{ hit.k }}</span>
              <span class="hit-body">
                <span class="hit-title">
                  <template v-for="(seg, i) in highlight(hit.t, query)" :key="i">
                    <mark v-if="seg.hit">{{ seg.text }}</mark>
                    <template v-else>{{ seg.text }}</template>
                  </template>
                  <span v-if="isReadHit(hit.u)" class="hit-read" title="这一话已经读过">已读</span>
                </span>
                <span v-if="hit.s" class="hit-sub muted">{{ hit.s }}</span>
              </span>
            </RouterLink>
          </li>
        </ul>

        <p v-if="remaining" class="more-row">
          <button class="more-btn" type="button" @click="showMore">
            显示更多（还有 {{ remaining }} 条）
          </button>
        </p>

        <p v-else class="hint muted">
          换个词试试，或者只搜其中两个字。整句太长时，每个词都必须能对上才会命中。
        </p>
      </template>
    </main>
  </div>
</template>

<style scoped>
.search-page {
  min-height: 100vh;
}

.search-bar {
  position: sticky;
  top: 0;
  z-index: 10;
  padding: 12px clamp(16px, 4vw, 40px);
  background: var(--color-bar);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--color-hairline);
}

/* 搜索框跟下面的结果同宽，别在 1440 屏上拉成一条通栏 */
.search-bar-inner {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: 780px;
  margin: 0 auto;
}

.field {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  transition: box-shadow 160ms ease;
}

.field:focus-within {
  box-shadow:
    inset 0 0 0 1px rgba(176, 61, 110, 0.45),
    0 0 0 3px rgba(176, 61, 110, 0.12);
}

.field-icon {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  fill: none;
  stroke: var(--color-muted);
  stroke-width: 1.6;
  stroke-linecap: round;
}

.field-input {
  flex: 1;
  min-width: 0;
  /*
   * type="search" 在 iOS 上有原生的 searchfield 外观：聚焦时它会在输入框四周画一圈
   * 方角高亮，且不跟随外层的胶囊圆角；只写 outline: none 压不住。
   * 这里把 appearance 归零、圆角继承外层，聚焦样式只留在 .field:focus-within 上。
   */
  appearance: none;
  -webkit-appearance: none;
  border: 0;
  border-radius: inherit;
  background: transparent;
  box-shadow: none;
  color: var(--color-text);
  font-family: var(--font-body);
  font-size: 15px;
  line-height: 1;
}

.field-input:focus,
.field-input:focus-visible {
  outline: none;
  box-shadow: none;
}

.field-input::-webkit-search-decoration,
.field-input::-webkit-search-results-button,
.field-input::-webkit-search-results-decoration {
  display: none;
}

.field-input::-webkit-search-cancel-button {
  display: none;
}

.field-clear {
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: var(--radius-circle);
  background: var(--color-frame);
  color: var(--color-muted);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.search-main {
  max-width: 780px;
  margin: 0 auto;
  padding: clamp(18px, 4vw, 30px) clamp(16px, 4vw, 32px) 80px;
}

/* 手机上一行放不下六档，横向滑动比折成两行更整齐 */
.kinds {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  margin: 0 -4px 16px;
  padding: 2px 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.kinds::-webkit-scrollbar {
  display: none;
}

.kind {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 12px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  color: var(--color-muted);
  font-family: var(--font-body);
  font-size: 12.5px;
  cursor: pointer;
  transition:
    color 160ms ease,
    box-shadow 160ms ease,
    background 160ms ease;
}

.kind:hover:not(:disabled) {
  color: var(--color-accent-ink);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.28);
}

.kind.is-on {
  background: var(--color-accent);
  box-shadow: none;
  color: #fff;
}

.kind:disabled {
  opacity: 0.45;
  cursor: default;
}

.kind-count {
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
}

.hint {
  margin: 0 0 10px;
  font-size: 14px;
  line-height: 1.7;
}

.examples {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 18px;
}

.example {
  height: 30px;
  padding: 0 12px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--color-frame);
  color: var(--color-accent-ink);
  font-family: var(--font-body);
  font-size: 13px;
  cursor: pointer;
}

.tip {
  font-size: 13px;
}

.hits {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.more-row {
  margin: 12px 0 0;
  display: flex;
  justify-content: center;
}

.more-btn {
  min-height: var(--ctl-h-compact);
  padding: 0 18px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  color: var(--color-text);
  font-family: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.more-btn:hover {
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.35);
  color: var(--color-accent-ink);
}

.more-btn:focus-visible {
  outline: 2px solid var(--color-accent-ink);
  outline-offset: 2px;
}

.hit {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 13px;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  color: inherit;
  text-decoration: none;
  transition:
    box-shadow 160ms ease,
    transform 160ms ease;
}

.hit:hover,
.hit:focus-visible {
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.38);
  outline: none;
}

.hit:focus-visible {
  outline: 2px solid var(--color-accent-ink);
  outline-offset: 2px;
}

.hit-kind {
  flex: 0 0 auto;
  margin-top: 1px;
  padding: 1px 7px;
  border-radius: var(--radius-xs);
  background: var(--color-frame);
  color: var(--color-accent-ink);
  font-size: 11px;
  line-height: 1.6;
}

.hit-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.hit-title {
  font-size: 15px;
  line-height: 1.5;
  word-break: break-word;
}

.hit-title mark {
  background: rgba(176, 61, 110, 0.18);
  color: inherit;
  border-radius: var(--radius-xs);
  padding: 0 1px;
}

.hit-read {
  margin-left: 6px;
  padding: 0 4px;
  border-radius: var(--radius-xs);
  box-shadow: inset 0 0 0 1px var(--color-hairline);
  color: var(--color-muted);
  font-size: 10px;
  line-height: 1.5;
  white-space: nowrap;
  vertical-align: 1px;
}

.hit-sub {
  font-size: 12.5px;
  line-height: 1.6;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.link-btn {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-accent-ink);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

@media (max-width: 800px) {
  .search-bar {
    gap: 8px;
    padding: 10px 14px;
  }

  .hit {
    padding: 10px 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .field,
  .kind,
  .hit {
    transition: none;
  }
}
</style>

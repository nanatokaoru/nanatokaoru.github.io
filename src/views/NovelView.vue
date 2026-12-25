<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { isPartId } from '@/data/catalog'
import {
  PARTS,
  loadNovelPart,
  novelChapterNums,
  novelNeighbors,
  novelTotalChars,
  type NovelChapter,
} from '@/data/novel'
import { useDocumentTitle } from '@/composables/useDocumentTitle'

const route = useRoute()

const part = computed(() => {
  const value = String(route.params.part ?? '')
  return isPartId(value) ? value : null
})

const num = computed(() => {
  const n = Number(route.params.id)
  return Number.isInteger(n) ? n : -1
})

/** 正文按篇章懒加载：进入本篇才拉本篇，切篇时作废旧请求 */
const chapters = ref<readonly NovelChapter[]>([])
const loading = ref(true)
const tocOpen = ref(false)
const tocPanel = ref<HTMLElement | null>(null)
const tocQuery = ref('')
let loadToken = 0

watch(
  part,
  async (value) => {
    tocOpen.value = false
    const token = (loadToken += 1)
    if (!value) {
      chapters.value = []
      loading.value = false
      return
    }
    loading.value = true
    const list = await loadNovelPart(value)
    if (token !== loadToken) return
    chapters.value = list
    loading.value = false
    prefetchSiblings()
  },
  { immediate: true },
)

/** 清单里的话号：正文还在下载时，目录也能先出话号，不至于连按钮都没有 */
const allNums = computed(() => (part.value ? novelChapterNums(part.value) : []))
const tocCount = computed(() => catalog.value.length || allNums.value.length)

/** 章节加载完成后空闲时预取另外两篇，跨篇换章不用再等整块下载 */
let siblingPrefetched = false
function prefetchSiblings() {
  if (siblingPrefetched) return
  siblingPrefetched = true
  const run = () => {
    for (const id of PARTS) {
      if (id !== part.value) void loadNovelPart(id).catch(() => undefined)
    }
  }
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 4000 })
  } else {
    window.setTimeout(run, 2500)
  }
}

/** 悬停顶栏「小说文稿」= 想去索引页，把三篇都备好 */
let allPrefetched = false
function prefetchAll() {
  if (allPrefetched) return
  allPrefetched = true
  for (const id of PARTS) void loadNovelPart(id).catch(() => undefined)
}

const chapter = computed(() => chapters.value.find((item) => item.num === num.value) ?? null)
const neighbors = computed(() => novelNeighbors(chapters.value, num.value))
const catalog = computed(() => chapters.value)
const totalChars = computed(() => novelTotalChars(chapters.value))

/** 搜索：话号包含或标题包含，均忽略大小写 */
const filteredCatalog = computed(() => {
  const q = tocQuery.value.trim().toLowerCase()
  if (!q) return catalog.value
  return catalog.value.filter(
    (item) => String(item.num).includes(q) || item.title.toLowerCase().includes(q),
  )
})

/** 正文未到位时的搜索：只按话号过滤清单 */
const filteredNums = computed(() => {
  if (catalog.value.length) return []
  const q = tocQuery.value.trim()
  if (!q) return allNums.value
  return allNums.value.filter((n) => String(n).includes(q))
})

/** 目录按卷分组，顺序与话号一致 */
const volumes = computed(() => {
  const groups: { volume: number; items: NovelChapter[] }[] = []
  for (const item of filteredCatalog.value) {
    const last = groups[groups.length - 1]
    if (last && last.volume === item.volume) last.items.push(item)
    else groups.push({ volume: item.volume, items: [item] })
  }
  return groups
})

function scrollToCurrent() {
  const panel = tocPanel.value
  const current = panel?.querySelector<HTMLElement>('.toc-item.current')
  if (!panel || !current) return
  panel.scrollTop = Math.max(0, current.offsetTop - panel.clientHeight / 2 + current.offsetHeight / 2)
}

function toggleToc() {
  tocOpen.value = !tocOpen.value
  if (tocOpen.value) {
    tocQuery.value = ''
    nextTick(scrollToCurrent)
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') tocOpen.value = false
}

watch(tocOpen, (open) => {
  if (open) window.addEventListener('keydown', onKeydown)
  else window.removeEventListener('keydown', onKeydown)
})

// 换话后收起目录，避免滚动位置停在上一篇
watch(num, () => {
  tocOpen.value = false
})

// 搜索时把面板拉回顶部，避免停在旧位置
watch(tocQuery, () => {
  if (tocPanel.value) tocPanel.value.scrollTop = 0
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

const readMinutes = computed(() => {
  if (!chapter.value) return 0
  return Math.max(1, Math.round(chapter.value.chars / 400))
})

useDocumentTitle(() => (chapter.value ? `第${chapter.value.num}话 ${chapter.value.title}` : '小说文稿'))

const mangaLink = computed(() => {
  if (!part.value) return { name: 'home' as const }
  return {
    name: 'read' as const,
    query: { part: part.value, source: 'chapter', id: String(num.value) },
  }
})

function novelLink(n: number) {
  return { name: 'novel' as const, params: { part: part.value, id: String(n) } }
}
</script>

<template>
  <div class="novel-page">
    <header class="novel-bar">
      <RouterLink v-if="part" class="chip" :to="{ name: 'part', params: { part } }">
        返回篇章
      </RouterLink>
      <RouterLink v-else class="chip" :to="{ name: 'home' }">返回专题</RouterLink>

      <RouterLink
        class="bar-title"
        :to="{ name: 'novel-index' }"
        @mouseenter="prefetchAll"
        @focus="prefetchAll"
      >
        小说文稿
      </RouterLink>

      <button
        v-if="tocCount"
        type="button"
        class="chip"
        aria-controls="novel-toc"
        :aria-expanded="tocOpen"
        @click="toggleToc"
      >
        {{ tocOpen ? '收起目录' : `目录 · ${tocCount} 话` }}
      </button>
    </header>

    <div v-if="tocOpen && tocCount" class="toc-backdrop" @click="tocOpen = false" />

    <div v-if="tocOpen && tocCount" id="novel-toc" ref="tocPanel" class="toc-panel">
      <div class="toc-head">
        <input
          v-model="tocQuery"
          type="search"
          class="toc-input"
          placeholder="搜索话号或标题，如 151 / 纾压"
          aria-label="在目录中搜索话号或标题"
        />
        <span v-if="catalog.length" class="toc-hit">
          {{ filteredCatalog.length }} / {{ catalog.length }}
        </span>
        <span v-else class="toc-hit">载入中 · {{ filteredNums.length }} 话</span>
      </div>

      <nav class="toc" aria-label="文稿目录">
        <template v-if="catalog.length">
          <section v-for="group in volumes" :key="group.volume" class="toc-group">
            <h2 class="toc-vol">
              第 {{ group.volume }} 卷
              <span class="toc-vol-meta">{{ group.items.length }} 话</span>
            </h2>
            <div class="toc-grid">
              <RouterLink
                v-for="item in group.items"
                :key="item.num"
                class="toc-item"
                :class="{ current: item.num === num }"
                :aria-current="item.num === num ? 'page' : undefined"
                :to="novelLink(item.num)"
                @click="tocOpen = false"
              >
                <span class="toc-num">{{ String(item.num).padStart(2, '0') }}</span>
                <span class="toc-name">{{ item.title }}</span>
              </RouterLink>
            </div>
          </section>
          <p v-if="!volumes.length" class="toc-empty">没有匹配的话，换个关键词试试。</p>
        </template>

        <template v-else>
          <div class="toc-grid toc-nums">
            <RouterLink
              v-for="n in filteredNums"
              :key="n"
              class="toc-item"
              :class="{ current: n === num }"
              :aria-current="n === num ? 'page' : undefined"
              :to="novelLink(n)"
              @click="tocOpen = false"
            >
              {{ String(n).padStart(2, '0') }}
            </RouterLink>
          </div>
          <p v-if="!filteredNums.length" class="toc-empty">没有匹配的话，换个关键词试试。</p>
          <p v-else class="toc-loading">正文载入中，标题稍后补齐。</p>
        </template>
      </nav>

      <div v-if="catalog.length" class="toc-jump">
        <RouterLink
          v-if="neighbors.prev"
          class="toc-jump-link"
          :to="novelLink(neighbors.prev.num)"
          @click="tocOpen = false"
        >
          <span class="toc-jump-dir">← 上一话</span>
          <span class="toc-jump-name">{{ neighbors.prev.title }}</span>
        </RouterLink>
        <span v-else class="toc-jump-link is-empty">
          <span class="toc-jump-dir">← 上一话</span>
          <span class="toc-jump-name">已经是第一话</span>
        </span>

        <RouterLink
          v-if="neighbors.next"
          class="toc-jump-link next"
          :to="novelLink(neighbors.next.num)"
          @click="tocOpen = false"
        >
          <span class="toc-jump-dir">下一话 →</span>
          <span class="toc-jump-name">{{ neighbors.next.title }}</span>
        </RouterLink>
        <span v-else class="toc-jump-link next is-empty">
          <span class="toc-jump-dir">下一话 →</span>
          <span class="toc-jump-name">已经是最后一话</span>
        </span>
      </div>
    </div>

    <main v-if="loading" class="sheet empty">
      <div class="paper">
        <p class="lede">正在载入文稿…</p>
      </div>
    </main>

    <main v-else-if="chapter" class="sheet">
      <article class="paper">
        <p class="meta">
          第 {{ chapter.num }} 话
          <span class="dot">·</span>
          第 {{ chapter.volume }} 卷
          <span class="dot">·</span>
          约 {{ chapter.chars }} 字
          <span class="dot">·</span>
          {{ readMinutes }} 分钟
        </p>
        <h1 class="title">{{ chapter.title }}</h1>

        <div class="prose">
          <p v-for="(text, i) in chapter.paragraphs" :key="i">{{ text }}</p>
        </div>
      </article>

      <footer class="sheet-foot">
        <RouterLink class="act" :to="mangaLink">对照漫画这一话</RouterLink>
        <span class="hint">文稿为本站根据原作逐话重写的叙述文本，非官方译本。</span>
      </footer>

      <nav class="pager" aria-label="文稿翻页">
        <RouterLink v-if="neighbors.prev" class="pager-link prev" :to="novelLink(neighbors.prev.num)">
          <span class="pager-label">上一话</span>
          <span class="pager-name">{{ neighbors.prev.title }}</span>
        </RouterLink>
        <span v-else class="pager-link is-empty" aria-hidden="true" />

        <RouterLink v-if="neighbors.next" class="pager-link next" :to="novelLink(neighbors.next.num)">
          <span class="pager-label">下一话</span>
          <span class="pager-name">{{ neighbors.next.title }}</span>
        </RouterLink>
        <span v-else class="pager-link is-empty" aria-hidden="true" />
      </nav>

      <p v-if="totalChars" class="footnote">本站已收录 {{ catalog.length }} 话文稿，共约 {{ totalChars }} 字。</p>
    </main>

    <main v-else class="sheet empty">
      <div class="paper">
        <h1 class="title">这一话还没有文稿</h1>
        <p class="lede">文稿按话陆续补写中，先看漫画或回到章节目录。</p>
        <RouterLink class="act" :to="mangaLink">去看漫画</RouterLink>
      </div>
    </main>
  </div>
</template>

<style scoped>
.novel-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-bottom: 72px;
  /* 通篇纯色底：不再叠径向高光，避免深色/反色环境下出现“亮团”把字冲淡 */
  background: var(--color-bg);
}

.novel-bar {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px clamp(16px, 4vw, 40px);
  background: var(--color-bar);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--color-hairline);
}

.bar-title {
  flex: 1;
  min-width: 0;
  font-family: var(--font-display);
  font-size: 15px;
  letter-spacing: 0.08em;
  color: var(--color-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chip {
  flex: 0 0 auto;
  height: 32px;
  display: inline-flex;
  align-items: center;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  color: var(--color-muted);
  font-size: 12.5px;
  cursor: pointer;
  transition: color 160ms ease, box-shadow 160ms ease;
}

.chip:hover {
  color: var(--color-accent-ink);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.28);
}

/* 只用于“点空白处关闭”，不染色：遮罩一旦压暗页面，
   iOS 底部半透明工具栏会跟着采样变灰 */
.toc-backdrop {
  position: fixed;
  inset: 57px 0 0;
  z-index: 19;
  background: transparent;
}

/* 悬浮在顶栏下方的目录面板：页面滚到哪里都能看到，且不改动阅读位置 */
.toc-panel {
  position: fixed;
  top: 57px;
  left: 50%;
  z-index: 20;
  width: min(720px, calc(100vw - 32px));
  max-height: min(70vh, calc(100dvh - 104px));
  margin: 0;
  padding: 0 clamp(12px, 3vw, 18px) 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: var(--radius-card);
  background: var(--color-surface);
  box-shadow:
    0 20px 46px rgba(59, 42, 51, 0.22),
    0 4px 12px rgba(59, 42, 51, 0.1),
    0 0 0 1px var(--color-hairline);
  scrollbar-width: thin;
  transform: translateX(-50%);
  animation: toc-in 170ms var(--motion-ease);
}

@keyframes toc-in {
  from {
    opacity: 0;
    transform: translate(-50%, -6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .toc-panel {
    animation: none;
  }
}

.toc-head {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 46px;
  background: var(--color-surface);
}

.toc-input {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: var(--color-bg);
  box-shadow: inset 0 0 0 1px var(--color-hairline);
  color: var(--color-text);
  font-size: 13px;
  font-family: inherit;
  outline: none;
  transition: box-shadow 140ms ease;
}

.toc-input::placeholder {
  color: var(--color-muted);
  opacity: 0.72;
}

.toc-input:focus {
  box-shadow: inset 0 0 0 1px var(--color-accent);
}

.toc-hit {
  flex: 0 0 auto;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
  opacity: 0.8;
}

.toc-empty {
  margin: 26px 2px;
  font-size: 13px;
  color: var(--color-muted);
  text-align: center;
}

.toc-jump {
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 0 10px;
  background: var(--color-surface);
  border-top: 1px solid var(--color-hairline);
}

.toc-jump-link {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--color-bg);
  color: var(--color-text);
  transition: color 140ms ease, background 140ms ease;
}

.toc-jump-link:hover {
  color: var(--color-accent-ink);
  background: var(--color-hover-soft);
}

.toc-jump-link.next {
  text-align: right;
  align-items: flex-end;
}

.toc-jump-link.is-empty {
  color: var(--color-muted);
  opacity: 0.7;
}

.toc-jump-dir {
  font-size: 11px;
  letter-spacing: 0.04em;
  color: var(--color-muted);
}

.toc-jump-name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
}

.toc {
  display: block;
}

.toc-group + .toc-group {
  margin-top: 8px;
}

.toc-vol {
  position: sticky;
  top: 46px;
  z-index: 1;
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  padding: 12px 2px 8px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-hairline);
  font-family: var(--font-display);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--color-muted);
}

.toc-vol-meta {
  font-size: 11px;
  letter-spacing: 0.04em;
  opacity: 0.72;
  font-variant-numeric: tabular-nums;
}

.toc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
  gap: 4px;
  padding-top: 8px;
}

.toc-item {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  min-width: 0;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--color-text);
  transition: background 140ms ease, color 140ms ease;
}

.toc-item:hover {
  background: var(--color-hover-soft);
  color: var(--color-accent-ink);
}

.toc-item.current {
  color: var(--color-accent-ink);
  background: rgba(176, 61, 110, 0.09);
  box-shadow: inset 2px 0 0 var(--color-accent);
}

.toc-item.current .toc-num {
  opacity: 1;
}

.toc-num {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  line-height: 1.8;
  color: var(--color-muted);
  opacity: 0.8;
}

.toc-name {
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  word-break: auto-phrase;
}

/* 正文未到位时的纯话号占位网格（选择器带 .toc-grid 提高权重，压过窄屏单列规则） */
.toc-grid.toc-nums {
  grid-template-columns: repeat(auto-fill, minmax(48px, 1fr));
  gap: 2px;
}

.toc-nums .toc-item {
  justify-content: center;
  padding: 6px 4px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

/* 纯话号格子里的当前话：用色块高亮，避免左侧竖条在居中内容上像括号 */
.toc-nums .toc-item.current {
  box-shadow: none;
  background: rgba(176, 61, 110, 0.14);
  color: var(--color-accent-ink);
  font-weight: 600;
}

.toc-loading {
  padding: 14px 2px 4px;
  font-size: 12px;
  color: var(--color-muted);
}


.sheet {
  max-width: 720px;
  margin: 0 auto;
  padding: clamp(28px, 6vw, 56px) clamp(20px, 5vw, 32px) 48px;
}

/* 标题、元信息、正文同处一块不透明纸面：文字不再直接压在页面底色/渐变上 */
.paper {
  padding: clamp(22px, 5vw, 34px) clamp(18px, 4.6vw, 30px) clamp(26px, 5vw, 36px);
  border-radius: calc(var(--radius-card) + 4px);
  background: var(--color-surface);
  box-shadow: 0 2px 10px rgba(59, 42, 51, 0.05), inset 0 0 0 1px rgba(59, 42, 51, 0.04);
}

.meta {
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

.dot {
  margin: 0 6px;
  opacity: 0.5;
}

.title {
  margin: 14px 0 22px;
  font-family: var(--font-display);
  font-size: clamp(25px, 5vw, 33px);
  line-height: 1.35;
  letter-spacing: 0.04em;
  color: var(--color-text);
}

.prose {
  padding-top: 18px;
  border-top: 1px solid var(--color-frame);
  font-family: var(--font-display);
  font-size: 17.5px;
  line-height: 2;
  color: var(--color-text);
  text-align: justify;
}

.prose p {
  text-indent: 2em;
  margin-bottom: 0.4em;
  word-break: auto-phrase;
}

.sheet-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  margin-top: 44px;
  padding-top: 20px;
  border-top: 1px solid var(--color-frame);
}

.act {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--color-accent);
  color: #fff;
  font-size: 13px;
  box-shadow: var(--shadow-btn);
  transition: background 160ms ease;
}

.act:hover {
  background: #9c345f;
}

.hint {
  flex: 1 1 220px;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--color-muted);
  opacity: 0.85;
}

.pager {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 28px;
}

.pager-link {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: var(--radius-card);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
  transition: transform 200ms var(--motion-ease);
}

.pager-link:not(.is-empty):hover {
  transform: translateY(-2px);
}

.pager-link.next {
  text-align: right;
}

.pager-link.is-empty {
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--color-frame);
}

.pager-label {
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--color-muted);
}

.pager-name {
  font-family: var(--font-display);
  font-size: 15px;
}

.footnote {
  margin-top: 24px;
  font-size: 11.5px;
  color: var(--color-muted);
  text-align: center;
}

.empty {
  text-align: center;
  padding-top: 20vh;
}

.empty .title {
  margin-bottom: 12px;
}

.lede {
  margin-bottom: 24px;
  color: var(--color-muted);
  font-size: 14px;
}

@media (max-width: 720px) {
  .prose {
    font-size: 16.5px;
    line-height: 1.95;
  }

  .title {
    margin-bottom: 18px;
  }

  .toc-panel {
    width: calc(100vw - 24px);
    max-height: min(72vh, calc(100dvh - 96px));
  }

  .toc-grid {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  }

  .pager {
    grid-template-columns: 1fr;
  }

  .pager-link.next {
    text-align: left;
  }
}

/* 窄屏单列：话名不会在「（后篇）」这种括号里断行 */
@media (max-width: 480px) {
  .toc-grid {
    grid-template-columns: 1fr;
  }

  .toc-item {
    padding: 8px 10px;
  }
}

/* 深色环境的结构微调；配色 token 统一由 base.css 提供 */
@media (prefers-color-scheme: dark) {
  .novel-bar {
    background: var(--color-bar);
    border-bottom-color: rgba(255, 255, 255, 0.08);
  }

  .paper {
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.42), inset 0 0 0 1px rgba(255, 255, 255, 0.06);
  }

  .toc-panel {
    box-shadow:
      0 20px 46px rgba(0, 0, 0, 0.6),
      0 4px 12px rgba(0, 0, 0, 0.4),
      0 0 0 1px rgba(255, 255, 255, 0.08);
  }

  .toc-item.current {
    background: rgba(229, 140, 179, 0.16);
    box-shadow: inset 2px 0 0 var(--color-accent-ink);
  }

  .pager-link.is-empty {
    background: transparent;
  }
}
</style>

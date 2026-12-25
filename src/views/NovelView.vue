<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BackLink from '@/components/BackLink.vue'
import { getPartMeta, isPartId } from '@/data/catalog'
import {
  crossPartChapter,
  loadNovelParagraphs,
  novelCatalog,
  novelNeighbors,
  novelTotalChars,
  prefetchNovelChapter,
  prefetchNovelNearby,
  type NovelChapterInfo,
} from '@/data/novel'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { useNovelProgress } from '@/composables/useNovelProgress'
import { MEASURE_PX, TEXT_SIZE_PX, useReaderPrefs } from '@/composables/useReaderPrefs'
import { useTheme, type ThemePref } from '@/composables/useTheme'
import type { PartId } from '@/types/comic'

const route = useRoute()
const router = useRouter()

const part = computed(() => {
  const value = String(route.params.part ?? '')
  return isPartId(value) ? value : null
})

const num = computed(() => {
  const n = Number(route.params.id)
  return Number.isInteger(n) ? n : -1
})

/** 目录、翻页、字数全部走清单，同步可用；只有正文需要下载 */
const catalog = computed<readonly NovelChapterInfo[]>(() =>
  part.value ? novelCatalog(part.value) : [],
)

/**
 * 阅读排版偏好：字号 / 行宽 / 首行缩进，写进 localStorage，换话换篇章都保持。
 * 只用 CSS 变量下发，改设置不动正文结构，也不会让段落重排两次。
 */
const { textSize, measure, indent, setTextSize, setMeasure, setIndent } = useReaderPrefs()
const readerStyle = computed(() => ({
  '--novel-size': `${TEXT_SIZE_PX[textSize.value].desk}px`,
  '--novel-size-narrow': `${TEXT_SIZE_PX[textSize.value].narrow}px`,
  '--novel-measure': `${MEASURE_PX[measure.value]}px`,
  '--novel-indent': indent.value === 'flush' ? '0' : '2em',
  // 不缩进时靠段间距分段落，否则整篇会糊成一块
  '--novel-para-gap': indent.value === 'flush' ? '1.05em' : '0.4em',
}))

const TEXT_SIZE_OPTIONS = [
  { value: 'sm', label: '小' },
  { value: 'md', label: '标准' },
  { value: 'lg', label: '大' },
  { value: 'xl', label: '特大' },
] as const

const MEASURE_OPTIONS = [
  { value: 'narrow', label: '窄' },
  { value: 'normal', label: '标准' },
  { value: 'wide', label: '宽' },
] as const

const INDENT_OPTIONS = [
  { value: 'indent', label: '首行缩进' },
  { value: 'flush', label: '段间留白' },
] as const

/** 纸面配色：白天在户外可以把深色系统临时切回浅色，不用去改手机设置 */
const { themePref, setThemePref } = useTheme()

const THEME_OPTIONS: readonly { value: ThemePref; label: string }[] = [
  { value: 'auto', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]

const prefsOpen = ref(false)

function togglePrefs() {
  prefsOpen.value = !prefsOpen.value
  if (prefsOpen.value) tocOpen.value = false
}
const neighbors = computed(() => novelNeighbors(catalog.value, num.value))
const totalChars = computed(() => (part.value ? novelTotalChars(part.value) : 0))
const chapter = computed(() => catalog.value.find((item) => item.num === num.value) ?? null)
const tocCount = computed(() => catalog.value.length)

/**
 * 篇章交界处接着读：读到本篇最后一话，底部给夏日篇第一话，
 * 而不是留一个空格子让人回目录；整条线走完才是真的读完。
 */
const crossPrev = computed(() =>
  !neighbors.value.prev && part.value ? crossPartChapter(part.value, -1) : null,
)
const crossNext = computed(() =>
  !neighbors.value.next && part.value ? crossPartChapter(part.value, 1) : null,
)
const seriesEnd = computed(() => !neighbors.value.next && !crossNext.value)
const partLabel = computed(() => (part.value ? getPartMeta(part.value).label : ''))

function crossLabel(target: { part: PartId; chapter: NovelChapterInfo }) {
  return `${getPartMeta(target.part).label} 第 ${target.chapter.num} 话`
}

function crossLink(target: { part: PartId; chapter: NovelChapterInfo }) {
  return { name: 'novel' as const, params: { part: target.part, id: String(target.chapter.num) } }
}

/** 正文按篇章懒加载：进入本篇才拉本篇，换话时作废旧请求 */
const paragraphs = ref<readonly string[]>([])
const loading = ref(true)
const tocOpen = ref(false)
const tocPanel = ref<HTMLElement | null>(null)
const tocQuery = ref('')
let loadToken = 0

watch(
  [part, num],
  async ([currentPart, currentNum]) => {
    tocOpen.value = false
    prefsOpen.value = false
    const token = (loadToken += 1)
    if (!currentPart || currentNum < 0) {
      paragraphs.value = []
      loading.value = false
      return
    }
    loading.value = true
    const text = await loadNovelParagraphs(currentPart, currentNum)
    if (token !== loadToken) return
    paragraphs.value = text
    loading.value = false
    if (text.length) markRead(currentPart, currentNum)
    prefetchAround(currentPart, currentNum)
  },
  { immediate: true },
)

/** 记下阅读进度，篇章页可以「继续读」 */
const { save: saveProgress, markRead, readNumbers } = useNovelProgress()
watch(
  chapter,
  (value) => {
    if (!value?.part) return
    saveProgress({ part: value.part, num: value.num, title: value.title, at: Date.now() })
  },
  { immediate: true },
)

/** 前后各两话排队取好；本话在篇首/篇尾时把跨篇接力的那一话也取上 */
function prefetchAround(currentPart: PartId, currentNum: number) {
  prefetchNovelNearby(currentPart, currentNum, 2)
  const next = crossNext.value
  if (next) prefetchNovelChapter(next.part, next.chapter.num)
  const prev = crossPrev.value
  if (prev) prefetchNovelChapter(prev.part, prev.chapter.num)
}

/** 搜索：话号包含或标题包含，均忽略大小写 */
const filteredCatalog = computed(() => {
  const q = tocQuery.value.trim().toLowerCase()
  if (!q) return catalog.value
  return catalog.value.filter(
    (item) => String(item.num).includes(q) || item.title.toLowerCase().includes(q),
  )
})

/** 目录按卷分组，顺序与话号一致 */
const volumes = computed(() => {
  const groups: { volume: number; items: NovelChapterInfo[] }[] = []
  for (const item of filteredCatalog.value) {
    const last = groups[groups.length - 1]
    if (last && last.volume === item.volume) last.items.push(item)
    else groups.push({ volume: item.volume, items: [item] })
  }
  return groups
})

/** 卷折叠：默认只展开当前卷；搜索时全部展开，否则搜到别的卷也看不见 */
const openVolumes = ref<Set<number>>(new Set())
const currentVolume = computed(() => chapter.value?.volume ?? null)

/** 读过的话号：目录里打点、卷头显示「已读 x/y」 */
const readSet = computed(() => new Set(part.value ? readNumbers(part.value) : []))
function readCountOf(items: readonly NovelChapterInfo[]): number {
  let count = 0
  for (const item of items) if (readSet.value.has(item.num)) count += 1
  return count
}

function isVolumeOpen(volume: number): boolean {
  if (tocQuery.value.trim()) return true
  return openVolumes.value.has(volume)
}

function toggleVolume(volume: number) {
  const next = new Set(openVolumes.value)
  if (next.has(volume)) next.delete(volume)
  else next.add(volume)
  openVolumes.value = next
}

/*
 * 卷展开/收起用 height 过渡，而不是 grid-template-rows: 0fr→1fr：
 * 后者在旧版 Safari 上不支持插值，iOS 内置浏览器会直接跳变。
 * 搜索时（所有卷同时张开）和系统开启「减少动态效果」时不做动画，避免整屏一起抖。
 */
function foldInstant() {
  if (tocQuery.value.trim()) return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function onFoldEnter(el: Element) {
  const box = el as HTMLElement
  if (foldInstant()) {
    box.style.height = 'auto'
    return
  }
  box.style.height = '0px'
  // 先让 0 高度落定一帧，否则浏览器会把两次赋值合并成一次，看不到过渡
  requestAnimationFrame(() => {
    box.style.height = `${box.scrollHeight}px`
  })
}

function onFoldAfterEnter(el: Element) {
  const box = el as HTMLElement
  box.style.height = ''
  box.style.overflow = ''
}

function onFoldLeave(el: Element) {
  const box = el as HTMLElement
  if (foldInstant()) {
    box.style.height = '0px'
    return
  }
  box.style.height = `${box.scrollHeight}px`
  requestAnimationFrame(() => {
    box.style.height = '0px'
  })
}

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
    // 默认只展开当前卷，其它卷折起来，手机上一屏就能看清整本结构
    openVolumes.value = new Set(currentVolume.value != null ? [currentVolume.value] : [])
    nextTick(scrollToCurrent)
  }
}

/** 顶栏在向下阅读时收起、向上滚时回来；目录展开时强制显示 */
const barHidden = ref(false)
let lastScrollY = 0
let scrollTicking = false

/**
 * 通篇阅读进度：顶部一条 2px 的线，只用 scaleX 更新，
 * 既不改布局也不触发重排；正文短到不用滚时保持 0。
 */
const readProgress = ref(0)

function updateProgress() {
  const max = document.documentElement.scrollHeight - window.innerHeight
  readProgress.value = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
}

function onScroll() {
  if (scrollTicking) return
  scrollTicking = true
  window.requestAnimationFrame(() => {
    const y = window.scrollY
    const delta = y - lastScrollY
    if (Math.abs(delta) > 8) {
      if (delta > 0 && y > 120) barHidden.value = true
      else if (delta < 0) barHidden.value = false
      lastScrollY = y
    }
    updateProgress()
    scrollTicking = false
  })
}

watch(tocOpen, (open) => {
  if (open) barHidden.value = false
})

// 顶栏一收起，悬在它下面的排版面板就没了「归属」，跟着关掉
watch(barHidden, (hidden) => {
  if (hidden) prefsOpen.value = false
})

watch(num, () => {
  barHidden.value = false
  readProgress.value = 0
  void nextTick(updateProgress)
})

// 正文是异步塞进来的，换话/载入完成后高度才准
watch(loading, () => {
  void nextTick(updateProgress)
})

function goNeighbor(direction: 'prev' | 'next') {
  const target = direction === 'prev' ? neighbors.value.prev : neighbors.value.next
  const cross = direction === 'prev' ? crossPrev.value : crossNext.value
  tocOpen.value = false
  prefsOpen.value = false
  if (target) {
    void router.push(novelLink(target.num))
    return
  }
  // 本话是篇章的头/尾，直接接到相邻篇章的那一头
  if (cross) void router.push(crossLink(cross))
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    tocOpen.value = false
    prefsOpen.value = false
    return
  }
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (tocOpen.value) return

  const target = event.target as HTMLElement | null
  const tag = target?.tagName?.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return

  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    goNeighbor('prev')
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    goNeighbor('next')
  }
}

// 键盘翻页常驻；目录的 Esc 也走这里
onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', updateProgress)
  updateProgress()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', updateProgress)
})

/** 顶栏中央显示当前话，比固定写「小说文稿」有用 */
const barText = computed(() =>
  chapter.value ? `${chapter.value.num} · ${chapter.value.title}` : '小说文稿',
)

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
  <div class="novel-page" :style="readerStyle">
    <div class="read-progress" aria-hidden="true">
      <span class="read-progress-fill" :style="{ transform: `scaleX(${readProgress})` }" />
    </div>

    <header class="novel-bar" :class="{ 'is-hidden': barHidden }">
      <BackLink
        variant="icon"
        :to="part ? { name: 'part', params: { part } } : { name: 'home' }"
        :label="part ? '返回篇章' : '返回专题'"
      />

      <p class="bar-title" :title="barText">{{ barText }}</p>

      <button
        v-if="tocCount"
        type="button"
        class="chip"
        aria-controls="novel-toc"
        :aria-expanded="tocOpen"
        @click="toggleToc"
      >
        {{ tocOpen ? '收起' : '目录' }}
        <span class="chip-count">{{ tocCount }}</span>
      </button>

      <button
        type="button"
        class="chip pref-toggle"
        aria-controls="novel-prefs"
        :aria-expanded="prefsOpen"
        title="阅读设置：字号、行宽、缩进、纸面"
        @click="togglePrefs"
      >
        <svg class="pref-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d="M2.6 4.4h10.8M2.6 8h10.8M2.6 11.6h10.8" />
          <circle cx="6" cy="4.4" r="1.7" />
          <circle cx="10.4" cy="11.6" r="1.7" />
        </svg>
        <span class="pref-label">排版</span>
      </button>
    </header>

    <div
      v-if="(tocOpen && tocCount) || prefsOpen"
      class="toc-backdrop"
      @click="(tocOpen = false), (prefsOpen = false)"
    />

    <Transition name="pref">
      <div v-if="prefsOpen" id="novel-prefs" class="pref-panel" role="group" aria-label="阅读设置">
        <div class="pref-row">
          <span class="pref-name">字号</span>
          <div class="pref-segs" role="group" aria-label="正文字号">
            <button
              v-for="opt in TEXT_SIZE_OPTIONS"
              :key="opt.value"
              type="button"
              class="pref-seg"
              :class="{ active: textSize === opt.value }"
              :aria-pressed="textSize === opt.value"
              @click="setTextSize(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
        <div class="pref-row">
          <span class="pref-name">行宽</span>
          <div class="pref-segs" role="group" aria-label="正文行宽">
            <button
              v-for="opt in MEASURE_OPTIONS"
              :key="opt.value"
              type="button"
              class="pref-seg"
              :class="{ active: measure === opt.value }"
              :aria-pressed="measure === opt.value"
              @click="setMeasure(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
        <div class="pref-row">
          <span class="pref-name">缩进</span>
          <div class="pref-segs" role="group" aria-label="段落缩进">
            <button
              v-for="opt in INDENT_OPTIONS"
              :key="opt.value"
              type="button"
              class="pref-seg"
              :class="{ active: indent === opt.value }"
              :aria-pressed="indent === opt.value"
              @click="setIndent(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
        <div class="pref-row">
          <span class="pref-name">纸面</span>
          <div class="pref-segs" role="group" aria-label="纸面配色">
            <button
              v-for="opt in THEME_OPTIONS"
              :key="opt.value"
              type="button"
              class="pref-seg"
              :class="{ active: themePref === opt.value }"
              :aria-pressed="themePref === opt.value"
              @click="setThemePref(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </div>
    </Transition>


    <Transition name="toc">
      <div v-if="tocOpen && tocCount" id="novel-toc" ref="tocPanel" class="toc-panel">
        <div class="toc-head">
          <input
            v-model="tocQuery"
            type="search"
            class="toc-input"
            placeholder="搜索话号或标题，如 151 / 纾压"
            aria-label="在目录中搜索话号或标题"
          />
          <span class="toc-hit">{{ filteredCatalog.length }} / {{ catalog.length }}</span>
        </div>

        <nav class="toc" aria-label="文稿目录">
          <section
            v-for="group in volumes"
            :key="group.volume"
            class="toc-group"
            :class="{ 'is-current': group.items.some((item) => item.num === num) }"
          >
            <h2 class="toc-vol">
              <button
                type="button"
                class="toc-vol-btn"
                :aria-expanded="isVolumeOpen(group.volume)"
                @click="toggleVolume(group.volume)"
              >
                <span class="toc-vol-caret" :class="{ open: isVolumeOpen(group.volume) }" />
                <span class="toc-vol-name">第 {{ group.volume }} 卷</span>
                <span class="toc-vol-meta">
                  {{ group.items.length }} 话<template v-if="readCountOf(group.items)">
                    · 已读 {{ readCountOf(group.items) }}</template
                  >
                </span>
              </button>
            </h2>
            <Transition
              name="vol"
              @enter="onFoldEnter"
              @after-enter="onFoldAfterEnter"
              @leave="onFoldLeave"
            >
              <div v-if="isVolumeOpen(group.volume)" class="toc-fold">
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
                    <span
                      v-if="readSet.has(item.num)"
                      class="toc-read"
                      role="img"
                      aria-label="已读过"
                    />
                  </RouterLink>
                </div>
              </div>
            </Transition>
          </section>
          <p v-if="!volumes.length" class="toc-empty">没有匹配的话，换个关键词试试。</p>
        </nav>

        <div class="toc-jump">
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
    </Transition>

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
          <p v-for="(text, i) in paragraphs" :key="i">{{ text }}</p>
        </div>
      </article>

      <footer class="sheet-foot">
        <RouterLink class="act" :to="mangaLink">对照漫画这一话</RouterLink>
        <RouterLink class="foot-link" :to="{ name: 'novel-index' }">全部卷索引 →</RouterLink>
        <span class="hint">文稿为本站根据原作逐话重写的叙述文本，非官方译本。</span>
      </footer>

      <nav class="pager" aria-label="文稿翻页">
        <RouterLink v-if="neighbors.prev" class="pager-link prev" :to="novelLink(neighbors.prev.num)">
          <span class="pager-label">上一话</span>
          <span class="pager-name">{{ neighbors.prev.title }}</span>
        </RouterLink>
        <RouterLink
          v-else-if="crossPrev"
          class="pager-link prev is-cross"
          :to="crossLink(crossPrev)"
        >
          <span class="pager-label">上一篇 · {{ crossLabel(crossPrev) }}</span>
          <span class="pager-name">{{ crossPrev.chapter.title }}</span>
        </RouterLink>
        <span v-else class="pager-link is-empty" aria-hidden="true" />

        <RouterLink v-if="neighbors.next" class="pager-link next" :to="novelLink(neighbors.next.num)">
          <span class="pager-label">下一话</span>
          <span class="pager-name">{{ neighbors.next.title }}</span>
        </RouterLink>
        <RouterLink
          v-else-if="crossNext"
          class="pager-link next is-cross"
          :to="crossLink(crossNext)"
        >
          <span class="pager-label">{{ partLabel }}读完，接着看 {{ crossLabel(crossNext) }}</span>
          <span class="pager-name">{{ crossNext.chapter.title }}</span>
        </RouterLink>
        <span v-else class="pager-link is-empty" aria-hidden="true" />
      </nav>

      <p v-if="totalChars" class="footnote">
        本站已收录 {{ catalog.length }} 话文稿，共约 {{ totalChars }} 字。
      </p>
      <p v-if="seriesEnd" class="footnote is-end">你已经读到系列的最后一话，谢谢一路读到这里。</p>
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
  transition: transform 240ms var(--motion-ease);
  will-change: transform;
}

/* 向下读时让出屏幕，向上滚立刻回来 */
.novel-bar.is-hidden {
  transform: translateY(calc(-100% - 1px));
}

/* 顶部阅读进度：顶栏收起时它仍在，读到哪里一眼可见；正文不够一屏时自然为 0 */
.read-progress {
  position: fixed;
  top: env(safe-area-inset-top, 0px);
  left: 0;
  right: 0;
  z-index: 4;
  height: 3px;
  pointer-events: none;
}

.read-progress-fill {
  display: block;
  height: 100%;
  /* 深色下 --color-accent 太沉，用 accent-ink 才看得见这条线 */
  background: var(--color-accent-ink);
  transform: scaleX(0);
  transform-origin: 0 50%;
  transition: transform 90ms linear;
}

@media (prefers-reduced-motion: reduce) {
  .read-progress-fill {
    transition: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .novel-bar {
    transition: none;
  }
}

.bar-title {
  flex: 1;
  min-width: 0;
  font-family: var(--font-display);
  font-size: 14px;
  letter-spacing: 0.04em;
  color: var(--color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 160ms ease;
}

.bar-title:hover {
  color: var(--color-accent-ink);
}

.chip {
  flex: 0 0 auto;
  height: 32px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 14px;
  /* 浏览器给 button 的默认 outset 描边会在深色/浅色下变成一圈脏灰边，必须显式清掉 */
  border: none;
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  color: var(--color-muted);
  font-size: 12.5px;
  cursor: pointer;
  transition: color 160ms ease, box-shadow 160ms ease;
}


.chip-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.68;
}

/* 只在真有指针悬停的设备上给 hover，手机点完不会留下一直发红的按钮 */
@media (hover: hover) and (pointer: fine) {
  .chip:hover {
    color: var(--color-accent-ink);
    box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.28);
  }
}

/* 顶栏里的「排版」与「目录」同款胶囊，只是图标 + 文字，省宽度 */
.pref-icon {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.3;
  stroke-linecap: round;
  opacity: 0.85;
}

/* 排版面板：挂在顶栏右下方，改设置时正文不跳走 */
.pref-panel {
  position: fixed;
  top: 57px;
  right: clamp(16px, 4vw, 40px);
  z-index: 20;
  width: min(332px, calc(100vw - 32px));
  padding: 6px 14px;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow:
    0 16px 38px rgba(59, 42, 51, 0.16),
    0 2px 8px rgba(59, 42, 51, 0.08),
    inset 0 0 0 1px var(--color-frame);
}

.pref-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
}

.pref-row + .pref-row {
  border-top: 1px solid var(--color-frame);
}

.pref-name {
  flex: 0 0 auto;
  font-size: 12.5px;
  letter-spacing: 0.08em;
  color: var(--color-muted);
}

.pref-segs {
  display: inline-flex;
  flex: 0 0 auto;
  gap: 2px;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--color-bg);
  box-shadow: inset 0 0 0 1px var(--color-frame);
}

.pref-seg {
  height: 26px;
  padding: 0 10px;
  border: none;
  border-radius: var(--radius-pill);
  background: none;
  font-size: 12px;
  color: var(--color-muted);
  white-space: nowrap;
  cursor: pointer;
  transition: color 150ms ease, background 150ms ease, box-shadow 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .pref-seg:hover {
    color: var(--color-accent-ink);
  }
}

.pref-seg.active {
  background: var(--color-surface);
  color: var(--color-accent-ink);
  box-shadow:
    0 1px 3px rgba(59, 42, 51, 0.1),
    inset 0 0 0 1px rgba(176, 61, 110, 0.22);
}

.pref-enter-active,
.pref-leave-active {
  transition: opacity 150ms ease, transform 180ms var(--motion-ease);
}

.pref-enter-from,
.pref-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.985);
}

@media (prefers-reduced-motion: reduce) {
  .pref-enter-active,
  .pref-leave-active {
    transition: none;
  }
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
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow:
    0 20px 46px rgba(59, 42, 51, 0.22),
    0 4px 12px rgba(59, 42, 51, 0.1),
    0 0 0 1px var(--color-hairline);
  scrollbar-width: thin;
  transform: translateX(-50%);
}

/* 开面板和关面板都交代一下，直接把 700px 的板子拍上去太生硬 */
.toc-enter-active {
  transition:
    opacity 180ms var(--motion-ease),
    transform 180ms var(--motion-ease);
}

.toc-leave-active {
  transition:
    opacity 130ms ease,
    transform 130ms ease;
  pointer-events: none;
}

.toc-enter-from,
.toc-leave-to {
  opacity: 0;
  transform: translate(-50%, -6px);
}

/* 卷内容折叠：高度过渡，容器裁切 */
.toc-fold {
  display: block;
}

.vol-enter-active,
.vol-leave-active {
  overflow: hidden;
  transition: height 190ms var(--motion-ease);
}

.vol-leave-active {
  transition-duration: 160ms;
}

.vol-enter-from,
.vol-leave-to {
  height: 0;
}

@media (prefers-reduced-motion: reduce) {
  .toc-enter-active,
  .toc-leave-active,
  .vol-enter-active,
  .vol-leave-active {
    transition: none;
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
  /* type="search" 在 iOS 上会画一圈方角原生高亮，只写 outline: none 压不住 */
  appearance: none;
  -webkit-appearance: none;
  border: 0;
  border-radius: var(--radius-md);
  background: var(--color-bg);
  box-shadow: inset 0 0 0 1px var(--color-hairline);
  color: var(--color-text);
  font-size: 13px;
  font-family: inherit;
  outline: none;
  transition: box-shadow 140ms ease;
}

.toc-input::-webkit-search-decoration,
.toc-input::-webkit-search-cancel-button,
.toc-input::-webkit-search-results-button,
.toc-input::-webkit-search-results-decoration {
  display: none;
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
  border-radius: var(--radius-md);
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
  margin: 0;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-hairline);
}

.toc-vol-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: var(--ctl-h-compact);
  padding: 10px 2px;
  border: 0;
  background: transparent;
  font-family: var(--font-display);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--color-muted);
  text-align: left;
  cursor: pointer;
  transition: color 140ms ease;
}

.toc-vol-btn:hover {
  color: var(--color-accent-ink);
}

/* 当前卷在折叠态也要一眼可辨 */
.toc-group.is-current .toc-vol-btn {
  color: var(--color-accent-ink);
}

.toc-vol-caret {
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  opacity: 0.72;
  transform: rotate(-45deg);
  transition: transform 160ms var(--motion-ease);
}

.toc-vol-caret.open {
  transform: rotate(45deg);
}

.toc-vol-name {
  flex: 0 0 auto;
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
  border-radius: var(--radius-md);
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

/* 读过的话：条目右端一个小圆点，不抢标题的宽度 */
.toc-read {
  flex: 0 0 auto;
  align-self: center;
  width: 5px;
  height: 5px;
  margin-left: auto;
  border-radius: var(--radius-circle);
  background: var(--color-accent);
  opacity: 0.5;
}

.toc-item.current .toc-read {
  opacity: 0.95;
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


.sheet {
  max-width: var(--novel-measure, 720px);
  margin: 0 auto;
  padding: clamp(28px, 6vw, 56px) clamp(20px, 5vw, 32px) 48px;
  transition: max-width 220ms var(--motion-ease);
}

/* 标题、元信息、正文同处一块不透明纸面：文字不再直接压在页面底色/渐变上 */
.paper {
  padding: clamp(22px, 5vw, 34px) clamp(18px, 4.6vw, 30px) clamp(26px, 5vw, 36px);
  border-radius: calc(var(--radius-lg) + 4px);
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
  font-size: var(--novel-size, 17.5px);
  line-height: 2;
  color: var(--color-text);
  text-align: justify;
}

.prose p {
  text-indent: var(--novel-indent, 2em);
  margin-bottom: var(--novel-para-gap, 0.4em);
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

.foot-link {
  font-size: 12.5px;
  color: var(--color-muted);
  transition: color 140ms ease;
}

.foot-link:hover {
  color: var(--color-accent-ink);
}

.act {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 16px;
  border-radius: var(--radius-pill);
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
  border-radius: var(--radius-lg);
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

/* 篇章交界：这一格是「换篇接着读」，用主色标出来，和普通上下话区分开 */
.pager-link.is-cross {
  background: color-mix(in srgb, var(--color-accent) 7%, var(--color-surface));
  box-shadow:
    var(--shadow-card),
    inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 24%, transparent);
}

.pager-link.is-cross .pager-label {
  color: var(--color-accent-ink);
  letter-spacing: 0.04em;
}

/* 深色底下 7% 的掺色几乎看不出来，单独抬到 22% 才读得出「这是换篇」 */
html[data-theme='dark'] .pager-link.is-cross {
  background: color-mix(in srgb, var(--color-accent) 22%, var(--color-surface));
  box-shadow:
    var(--shadow-card),
    inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 55%, transparent);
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

.footnote.is-end {
  margin-top: 8px;
  color: var(--color-accent-ink);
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
    font-size: var(--novel-size-narrow, 16.5px);
    line-height: 1.95;
  }

  .pref-panel {
    left: 12px;
    right: 12px;
    width: auto;
  }

  .pref-seg {
    padding: 0 9px;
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

  /* 单列时空格子只会多出一个空框，直接收掉 */
  .pager-link.is-empty {
    display: none;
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
html[data-theme='dark'] .novel-bar {
  background: var(--color-bar);
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

html[data-theme='dark'] .paper {
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.42), inset 0 0 0 1px rgba(255, 255, 255, 0.06);
}

html[data-theme='dark'] .toc-panel {
  box-shadow:
    0 20px 46px rgba(0, 0, 0, 0.6),
    0 4px 12px rgba(0, 0, 0, 0.4),
    0 0 0 1px rgba(255, 255, 255, 0.08);
}

html[data-theme='dark'] .toc-item.current {
  background: rgba(229, 140, 179, 0.16);
  box-shadow: inset 2px 0 0 var(--color-accent-ink);
}

html[data-theme='dark'] .pager-link.is-empty {
  background: transparent;
}
</style>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowReactive, watch } from 'vue'
import { api as viewerApi } from 'v-viewer'
import { pageAspect } from '@/data/catalog'
import { imageUrl } from '@/data/imageBase'
import { advanceIndex, snapIndex } from './stripMath'
import { describePagesChange } from './pagesChange'

const DEFAULT_ASPECT = 0.708

const props = withDefaults(
  defineProps<{
    pages: string[]
    direction: 'rtl' | 'ltr'
    snapMode?: 'page' | 'spread'
    startAt?: 'start' | 'end'
    openIndex?: number
    /** Alternate file for a catalog page. The page list itself stays put. */
    displaySrc?: Record<string, string>
    /** 翻页（横向翻带）/ 竖排（纵向连续滚动）；默认翻页 */
    layout?: 'paged' | 'vertical'
  }>(),
  { snapMode: 'page', startAt: 'start', displaySrc: () => ({}), layout: 'paged' },
)

const isVertical = computed(() => props.layout === 'vertical')

const emit = defineEmits<{
  'index-change': [index: number]
  edge: [overflow: -1 | 1]
  tap: [clientX: number]
}>()

const scroller = ref<HTMLElement | null>(null)
const index = ref(0)
const dragging = ref(false)
const ready = ref(false)
const aspects = ref<number[]>([])
// Slot width is height × aspect. The image's intrinsic size must not drive it,
// or a language switch reflows again after the snap.
const stripHeight = ref(0)
const missingPages = ref<string[]>([])
// Pages whose image has finished loading; keyed by URL so re-appended pages stay loaded
const loadedPages = shallowReactive(new Set<string>())
// 只有当前页附近的格子才挂 `src`：前向窗口按视口可见页数折算，后向 1–2 页；
// 已放出的格子不再收回，回翻不会重下。每页宽高比来自 page-aspects.json，
// 没挂图的格子预留宽度也是准的。
// 窄屏（手机一屏一页）的断点：窗口与预热都按视口收放
const MOBILE_WIDTH = 600
// 预热引用持有上限：超出后丢最旧的一张，避免缓存引用无限增长
const WARM_CAP = 8
const WARM_BACK = 2
// 回翻方向的近窗页数（桌面）
const NEAR_BACK = 2

const nearSlots = shallowReactive(new Set<number>())
/**
 * 垫底图（LQIP，单张一两 KB）铺得比 `nearSlots` 更远一圈。
 *
 * 大屏上一屏能看到两三页，翻页后新露出来的那张要下几十上百 KB，从按下翻页
 * 到解码完成这段时间里，格子背景是接近纯黑的 #120e10 —— 看上去就像"黑屏加载"。
 * 把模糊的小图提前铺到近窗之外一两圈，滑进来时至少已经是这一页的轮廓。
 */
const thumbSlots = shallowReactive(new Set<number>())

/** 已预热过的地址（按 URL 去重，避免重复建 Image） */
const warmedPages = new Set<string>()
/** 持有的预热 Image 引用：不持有会被 GC 回收，字节可能白下；上限 WARM_CAP，按插入序丢最旧 */
const warmRefs = new Map<string, HTMLImageElement>()
/** 待预热队列：近窗图片 load 完之后再按空闲时段逐个放出，避免预热抢走马上要看的页的带宽 */
const warmQueue: number[] = []
let warmIdleHandle: number | null = null
let warmFallbackTimer: ReturnType<typeof setTimeout> | null = null
const viewportWidth = ref(0)

function isNarrowViewport() {
  return (scroller.value?.clientWidth ?? viewportWidth.value ?? 1280) < MOBILE_WIDTH
}

/** 实测当前视口能容纳几页：优先按已布局格子的真实尺寸累计，量不到再按宽高比估算 */
function measuredVisibleCount(): number {
  const el = scroller.value
  const width = el?.clientWidth ?? 0
  const height = el?.clientHeight ?? 0
  if (isVertical.value) {
    if (!height) return 1
    if (el && el.children.length > 0) {
      let acc = 0
      let count = 0
      for (const child of Array.from(el.children) as HTMLElement[]) {
        const h = child.getBoundingClientRect().height
        if (h < 2) continue
        acc += h
        count += 1
        if (acc >= height) break
      }
      if (count > 0) return count
    }
    const known = aspects.value.filter((a) => typeof a === 'number' && a > 0)
    const avgAspect = known.length > 0 ? known.reduce((n, a) => n + a, 0) / known.length : DEFAULT_ASPECT
    const slotH = (width || 1) / avgAspect
    return Math.max(1, Math.ceil(height / slotH))
  }
  if (!width) return 1
  if (el && el.children.length > 0) {
    let acc = 0
    let count = 0
    for (const child of Array.from(el.children) as HTMLElement[]) {
      const w = child.getBoundingClientRect().width
      if (w < 2) continue
      acc += w
      count += 1
      if (acc >= width) break
    }
    if (count > 0) return count
  }
  const h = stripHeight.value
  if (!h) return 1
  const known = aspects.value.filter((a) => typeof a === 'number' && a > 0)
  const avgAspect = known.length > 0 ? known.reduce((n, a) => n + a, 0) / known.length : DEFAULT_ASPECT
  const slotW = h * avgAspect
  return Math.max(1, Math.ceil(width / slotW))
}

/**
 * 近窗（挂 `<img src>`）半径。
 *
 * 前向 ≥ 可见页数 +1：下一次翻页才露出的那条 sliver 在翻页前就已经挂上 src、
 * 有一个阅读间隔去下载解码；对开模式一次翻两页，前向按两步折算。后向只留 1–2 页。
 * 窄屏一页可见，前向收到 1、后向收到 1，避免打开一话就把整张图拉光。
 */
function windowRadii() {
  const step = props.snapMode === 'spread' ? 2 : 1
  const narrow = isNarrowViewport()
  const visible = Math.max(1, measuredVisibleCount())
  const forward = narrow ? 1 : step * (visible + 1)
  const back = narrow ? 0 : NEAR_BACK
  return { step, visible, forward, back, narrow }
}

/** 近窗里还没解码完成的页数：预热要等这批 load 完再放出 */
function nearPending(): number {
  const { forward, back } = windowRadii()
  const c = index.value
  let pending = 0
  for (let i = Math.max(0, c - back); i <= Math.min(props.pages.length - 1, c + forward); i += 1) {
    const page = props.pages[i]
    if (page === undefined) continue
    const src = shownSrc(page)
    if (!loadedPages.has(src) && !missingPages.value.includes(src)) pending += 1
  }
  return pending
}

function canWarmAhead() {
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }).connection
  if (!conn) return true
  if (conn.saveData) return false
  return conn.effectiveType !== 'slow-2g' && conn.effectiveType !== '2g'
}

function warmAheadCount() {
  return isNarrowViewport() ? 1 : 4
}

function releaseWarmRef(src: string) {
  const evicted = warmRefs.get(src)
  warmRefs.delete(src)
  if (evicted) evicted.src = ''
}

function attachWarmImage(src: string) {
  if (warmedPages.has(src)) return
  warmedPages.add(src)
  const img = new Image()
  img.decoding = 'async'
  // 预热一律低优先级：马上要看的页先走高优先级
  img.fetchPriority = 'low'
  if (warmRefs.size >= WARM_CAP) {
    const oldest = warmRefs.keys().next().value
    if (oldest !== undefined) releaseWarmRef(oldest)
  }
  warmRefs.set(src, img)
  img.addEventListener('load', () => {
    // 真正解码进内存，插进 DOM 时不再等解码；失败静默
    if (typeof img.decode === 'function') void img.decode().catch(() => {})
  })
  img.addEventListener('error', () => {
    warmRefs.delete(src)
  })
  img.src = src
}

function warmPage(slot: number) {
  const page = props.pages[slot]
  if (page === undefined) return
  const src = renderSrc(page)
  if (!src) return
  attachWarmImage(src)
}

function drainWarmOne() {
  warmIdleHandle = null
  const slot = warmQueue.shift()
  if (slot === undefined) return
  warmPage(slot)
  if (warmQueue.length > 0) drainWarmSoon()
}

function drainWarmSoon() {
  if (warmIdleHandle !== null) return
  const idle = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
    }
  ).requestIdleCallback
  if (idle) {
    warmIdleHandle = idle(() => drainWarmOne(), { timeout: 400 })
  } else {
    warmIdleHandle = window.setTimeout(drainWarmOne, 120)
  }
}

/** 近窗图 load 完再预热；兜底定时器防止队列被弱网饿死 */
function scheduleWarmDrain() {
  if (warmQueue.length === 0) return
  if (nearPending() === 0) {
    drainWarmSoon()
    return
  }
  if (warmFallbackTimer === null) {
    warmFallbackTimer = setTimeout(() => {
      warmFallbackTimer = null
      drainWarmSoon()
    }, 2500)
  }
}

/** 沿翻页方向预热几页；桌面反方向留两页，窄屏不预热回翻页 */
function warmAround(center: number, dir: 1 | -1) {
  if (!canWarmAhead()) return
  const last = props.pages.length - 1
  const ahead = warmAheadCount()
  const backSteps = isNarrowViewport() ? 0 : WARM_BACK
  const slots: number[] = []
  for (let step = 1; step <= ahead; step += 1) {
    const aheadSlot = center + dir * step
    if (aheadSlot >= 0 && aheadSlot <= last) slots.push(aheadSlot)
  }
  for (let step = 1; step <= backSteps; step += 1) {
    const backSlot = center - dir * step
    if (backSlot >= 0 && backSlot <= last) slots.push(backSlot)
  }
  for (const slot of slots) {
    if (!warmQueue.includes(slot)) warmQueue.push(slot)
  }
  scheduleWarmDrain()
}

/**
 * 对外暴露的按 URL 预热：接缝预取等外部逻辑拿到地址后可直接调用。
 * 同样走弱网/省流量跳过与引用上限，不建 DOM 节点。
 */
function prefetchUrls(urls: string[]) {
  if (!canWarmAhead()) return
  for (const url of urls) {
    const src = imageUrl(url)
    if (!src) continue
    attachWarmImage(src)
  }
}

/** 整话替换（换话/换对）时清掉上一条预热队列与持有引用 */
function resetWarm() {
  warmQueue.length = 0
  if (warmFallbackTimer !== null) {
    clearTimeout(warmFallbackTimer)
    warmFallbackTimer = null
  }
  if (warmIdleHandle !== null) {
    const cancel = (
      window as unknown as { cancelIdleCallback?: (h: number) => void }
    ).cancelIdleCallback
    if (cancel) cancel(warmIdleHandle)
    else clearTimeout(warmIdleHandle)
    warmIdleHandle = null
  }
  warmRefs.forEach((img) => {
    img.src = ''
  })
  warmRefs.clear()
  warmedPages.clear()
}

function touchThumbWindow(center: number) {
  const last = props.pages.length - 1
  if (last < 0) return
  const { forward, back, step } = windowRadii()
  const thumbForward = forward + 2 * step
  const thumbBack = back + 2
  for (let i = Math.max(0, center - thumbBack); i <= Math.min(last, center + thumbForward); i += 1) {
    thumbSlots.add(i)
  }
}

function touchWindow(center: number) {
  const last = props.pages.length - 1
  if (last < 0) return
  const { forward, back } = windowRadii()
  for (let i = Math.max(0, center - back); i <= Math.min(last, center + forward); i += 1) {
    nearSlots.add(i)
  }
}

/** 当前页到下一屏走高优先级；已回翻的历史页与更外层的格子低优先级 */
function slotPriority(i: number): 'high' | 'low' {
  const { step, visible } = windowRadii()
  const d = i - index.value
  if (d < 0) return 'low'
  return d <= step * visible ? 'high' : 'low'
}
// 显示的图片地址整体切换（如中/日文）时加一，用来让整条阅读带做一次很短的淡入；
// 只改透明度，不碰图片节点与布局。
const switchTick = ref(0)
// 切换语言后，每一页的宽度都会变。校正必须等新宽度真正写进布局之后再做，
// 而且之后陆续解码的页还在改宽度，所以这段时间里即使读者已经翻过页，也要把
// 原来那一页拉回视口边缘。读者一旦自己拖动或翻页，就立刻取消。
const switching = ref(false)
let switchAnchor: number | null = null
let switchGen = 0
let switchTimer: ReturnType<typeof setTimeout> | null = null

function shownSrc(page: string) {
  return props.displaySrc[page] || page
}

/**
 * 真正写进 `<img src>` 的地址。shownSrc 保持目录里的 `/image/...` 原样，
 * 垫底图（/thumbs/lqip/**）和宽高比表都按它查，只有出网时才套基址。
 */
function renderSrc(page: string) {
  return imageUrl(shownSrc(page))
}

function slotStyle(slot: number) {
  const aspect = aspects.value[slot] ?? DEFAULT_ASPECT
  if (isVertical.value) {
    // 竖排下每页宽度=容器宽、高度=宽/宽高比；width 必须读 viewportWidth 这个 ref，
    // 直接读 scroller.clientWidth 不是响应式依赖，转屏后高度不会重算。
    const width = viewportWidth.value || (scroller.value?.clientWidth ?? 0)
    if (!width) return { aspectRatio: String(aspect), width: '100%' }
    const height = Math.max(1, Math.round(width / aspect))
    return { width: '100%', height: `${height}px`, flexBasis: `${height}px` }
  }
  const height = stripHeight.value
  if (!height) return { aspectRatio: String(aspect) }
  const width = Math.max(1, Math.round(height * aspect))
  return { width: `${width}px`, flexBasis: `${width}px` }
}

function syncStripHeight() {
  const next = scroller.value?.clientHeight ?? 0
  viewportWidth.value = scroller.value?.clientWidth ?? 0
  if (!next || next === stripHeight.value) return
  const hadHeight = stripHeight.value > 0
  stripHeight.value = next
  if (hadHeight && ready.value && !dragging.value && switchAnchor === null) {
    void nextTick(() => scrollToLogicalIndex(index.value, 'auto'))
  }
}

function isLoading(page: string) {
  const src = shownSrc(page)
  return !loadedPages.has(src) && !missingPages.value.includes(src)
}

/**
 * 大图到之前垫一张 32px 的极低清图当背景：原来那一格是近黑的底色，
 * 翻开一话、快速翻页时会闪一下黑。
 *
 * 路径是镜像的（`/image/a/b/6.jpg` → `/thumbs/lqip/a/b/6.webp`，
 * 由 `scripts/make_lqip.py` 生成），所以这里不需要映射表；
 * 不在 /image/ 下的地址（比如外部链接）就不垫，退回原来的骨架屏。
 */
function backdrop(page: string) {
  const src = shownSrc(page)
  if (!src.startsWith('/image/')) return ''
  const rel = src.slice('/image/'.length).replace(/\.(jpe?g|png|webp)$/i, '.webp')
  return `/thumbs/lqip/${rel}`
}

const TAP_SLOP = 12
const TAP_DELAY_MS = 320
let dragStartX = 0
let dragStartY = 0
let dragStartScroll = 0
let tapTimer: ReturnType<typeof setTimeout> | null = null
let suppressTap = false
let wheelTimer: ReturnType<typeof setTimeout> | null = null
let syncingFromCode = false
let userMoved = false
let prepareToken = 0
// Only a full replace may invalidate a pending replace. An append landing
// while the initial placement is still waiting for its frame must not leave
// the reader stuck in the not-ready state.
let replaceToken = 0
let programmaticTarget: number | null = null
let syncTimer: ReturnType<typeof setTimeout> | null = null

function openingIndex() {
  const max = Math.max(0, props.pages.length - 1)
  if (isVertical.value) {
    if (
      typeof props.openIndex === 'number' &&
      Number.isInteger(props.openIndex) &&
      props.openIndex >= 0
    ) {
      return Math.min(props.openIndex, max)
    }
    return props.startAt === 'end' ? max : 0
  }
  if (
    typeof props.openIndex === 'number' &&
    Number.isInteger(props.openIndex) &&
    props.openIndex >= 0
  ) {
    return snapIndex(Math.min(props.openIndex, max), props.snapMode, props.pages.length)
  }
  if (props.startAt === 'end') {
    return snapIndex(max, props.snapMode, props.pages.length)
  }
  return 0
}

function freezeAspects(urls: string[]) {
  return urls.map(
    (url, i) => pageAspect(shownSrc(url)) ?? aspects.value[i] ?? DEFAULT_ASPECT,
  )
}

/** Natural aspect of the image element, once it is actually showing this slot's file. */
function liveAspect(slot: number): number | null {
  const el = scroller.value
  const src = shownSrc(props.pages[slot] ?? '')
  const img = el?.children[slot]?.querySelector('img')
  if (!(img instanceof HTMLImageElement) || !img.complete || !img.naturalHeight) return null
  if (img.getAttribute('src') !== src) return null
  return img.naturalWidth / img.naturalHeight
}

/** Cached images can be complete before @load is bound, so also read the DOM. */
function syncMeasuredAspects() {
  const el = scroller.value
  if (!el) return false
  const next = aspects.value.slice()
  let changed = false
  for (let i = 0; i < el.children.length; i += 1) {
    const aspect = liveAspect(i)
    if (aspect == null) continue
    // During a switch the element can still report the previous file's size.
    // Keep the aspect measured ahead of time instead of adopting that stale one.
    const known = pageAspect(shownSrc(props.pages[i] ?? ''))
    if (switchAnchor !== null && known !== undefined && Math.abs(known - aspect) > 0.02) continue
    loadedPages.add(shownSrc(props.pages[i] ?? ''))
    if (Math.abs((next[i] ?? 0) - aspect) < 0.01) continue
    next[i] = aspect
    changed = true
  }
  if (changed) aspects.value = next
  return changed
}

function onShownLoad(slot: number, event: Event) {
  const img = event.target as HTMLImageElement
  const src = shownSrc(props.pages[slot] ?? '')
  // A load for the previous edition can arrive after the src has already moved on.
  // 注意比的是真正写进属性里的地址（带图片基址），不是目录里的 /image 路径。
  if (img.getAttribute('src') !== imageUrl(src)) return
  loadedPages.add(src)
  scheduleWarmDrain()
  const anchor = switchAnchor
  const gen = switchGen
  if (!img.naturalHeight) return
  const aspect = img.naturalWidth / img.naturalHeight
  // The slot width was reserved from the premeasured file. A bitmap that
  // disagrees is still the previous edition; adopting it moves the page.
  const known = pageAspect(src)
  if (known !== undefined && Math.abs(known - aspect) > 0.02) return
  const changed = Math.abs((aspects.value[slot] ?? 0) - aspect) >= 0.01
  if (changed) {
    const next = aspects.value.slice()
    next[slot] = aspect
    aspects.value = next
  }
  // A page at or before the one on screen moves that page's offset.
  if (anchor !== null && slot <= anchor) {
    if (changed) settleSwitch(anchor, gen)
    return
  }
  if (changed && !userMoved && slot <= index.value) {
    void nextTick(() => scrollToLogicalIndex(index.value, 'auto'))
  }
}

function logicalIndexFromScroll(): number {
  const el = scroller.value
  if (!el || props.pages.length === 0) return 0
  const children = Array.from(el.children) as HTMLElement[]
  if (!children.length) return 0
  if (isVertical.value) {
    // 某一页的中心越过视口中线即判为当前页：取中线之上、最后一个中心过线的格子
    const edge = el.getBoundingClientRect()
    const midY = edge.top + el.clientHeight / 2
    let best = 0
    let bestCenter = -Infinity
    children.forEach((child, i) => {
      const box = child.getBoundingClientRect()
      if (box.height < 2) return
      const center = box.top + box.height / 2
      if (center <= midY && center > bestCenter) {
        bestCenter = center
        best = i
      }
    })
    return best
  }
  const edge = el.getBoundingClientRect()
  let best = 0
  let bestDist = Infinity
  children.forEach((child, i) => {
    const box = child.getBoundingClientRect()
    if (box.width < 2) return
    const dist =
      props.direction === 'rtl' ? Math.abs(box.right - edge.right) : Math.abs(box.left - edge.left)
    if (dist < bestDist) {
      bestDist = dist
      best = i
    }
  })
  return best
}

function releaseProgrammaticScroll() {
  // A language switch still owes the current page a corrected offset.
  // An earlier scrollend must not clear that and let the view adopt a stray page.
  if (switchAnchor !== null) return
  syncingFromCode = false
  programmaticTarget = null
}

function armSwitchAnchor(anchor: number) {
  const gen = ++switchGen
  switchAnchor = anchor
  switching.value = true
  programmaticTarget = anchor
  syncingFromCode = true
  if (switchTimer) clearTimeout(switchTimer)
  // Fallback only. The anchor normally ends once every page up to the
  // current one has reported its size and the view has been re-snapped.
  // A newer switch bumps switchGen, so this timer cannot finish that one.
  switchTimer = setTimeout(() => {
    switchTimer = null
    if (switchGen !== gen) return
    switchAnchor = null
    switching.value = false
    releaseProgrammaticScroll()
  }, 8000)
  return gen
}

function cancelSwitchAnchor() {
  if (switchAnchor === null && !switching.value) return
  switchAnchor = null
  switching.value = false
  if (switchTimer) clearTimeout(switchTimer)
  switchTimer = null
  releaseProgrammaticScroll()
}

function expectedSlotWidth(slot: number) {
  const height = stripHeight.value
  if (!height) return 0
  return Math.max(1, Math.round(height * (aspects.value[slot] ?? DEFAULT_ASPECT)))
}

/** True once every slot up to the current page is the width we just reserved. */
function pagesThroughAnchorReady(anchor: number) {
  const el = scroller.value
  if (!el || !stripHeight.value) return false
  for (let i = 0; i <= anchor && i < props.pages.length; i += 1) {
    const child = el.children[i] as HTMLElement | undefined
    if (!child) return false
    if (Math.abs(child.offsetWidth - expectedSlotWidth(i)) > 1) return false
  }
  return true
}

function finishSwitchAnchor(anchor: number, gen: number, force = false) {
  if (switchGen !== gen || switchAnchor !== anchor) return
  if (!force && !pagesThroughAnchorReady(anchor)) return
  scrollToLogicalIndex(anchor, 'auto')
  switchAnchor = null
  switching.value = false
  if (switchTimer) clearTimeout(switchTimer)
  switchTimer = null
  releaseProgrammaticScroll()
}

let settleToken = 0

// RTL flex can keep the previous widths for a frame after Vue writes the new
// ones. Snap on every frame until the reserved widths are actually on screen.
function settleSwitch(anchor: number, gen: number) {
  const token = ++settleToken
  void (async () => {
    await nextTick()
    let stable = 0
    for (let frame = 0; frame < 24; frame += 1) {
      if (token !== settleToken || switchGen !== gen) return
      await new Promise((resolve) => requestAnimationFrame(resolve))
      if (token !== settleToken || switchGen !== gen) return
      scrollToLogicalIndex(anchor, 'auto')
      if (pagesThroughAnchorReady(anchor)) {
        stable += 1
        if (stable >= 2) {
          finishSwitchAnchor(anchor, gen)
          return
        }
      } else {
        stable = 0
      }
    }
    if (token === settleToken && switchGen === gen) finishSwitchAnchor(anchor, gen, true)
  })()
}

let slideFrame = 0

function stopSlide() {
  if (!slideFrame) return
  cancelAnimationFrame(slideFrame)
  slideFrame = 0
}

function scrollToLogicalIndex(logical: number, behavior: ScrollBehavior = 'auto') {
  const el = scroller.value
  if (!el) return
  const child = el.children[logical] as HTMLElement | undefined
  if (!child) return

  if (isVertical.value) {
    const span = Math.max(0, el.scrollHeight - el.clientHeight)
    const top = Math.max(0, Math.min(span, child.offsetTop))
    programmaticTarget = logical
    syncingFromCode = true
    stopSlide()
    if (syncTimer) clearTimeout(syncTimer)
    el.scrollTo({ top, behavior: behavior === 'smooth' ? 'smooth' : 'auto' })
    syncTimer = setTimeout(() => releaseProgrammaticScroll(), 80)
    return
  }

  const span = Math.max(0, el.scrollWidth - el.clientWidth)
  const raw =
    props.direction === 'rtl'
      ? child.offsetLeft + child.offsetWidth - el.clientWidth
      : child.offsetLeft
  // Chrome keeps RTL scrollLeft in [-span, 0]: 0 is the right edge (page 1).
  const left =
    props.direction === 'rtl' ? Math.max(-span, Math.min(0, raw)) : Math.max(0, Math.min(span, raw))

  programmaticTarget = logical
  syncingFromCode = true
  stopSlide()

  const finish = () => {
    if (programmaticTarget !== logical) return
    releaseProgrammaticScroll()
  }
  if (syncTimer) clearTimeout(syncTimer)

  // Windows can turn off control animations. Native smooth scroll then jumps,
  // so a page turn moves scrollLeft itself over a short ease-out.
  const distance = left - el.scrollLeft
  if (behavior !== 'smooth' || Math.abs(distance) < 2) {
    el.scrollLeft = left
    syncTimer = setTimeout(finish, 80)
    return
  }

  const start = el.scrollLeft
  const duration = 320
  const began = performance.now()
  const step = (now: number) => {
    if (programmaticTarget !== logical) {
      slideFrame = 0
      return
    }
    const t = Math.min(1, (now - began) / duration)
    const eased = 1 - (1 - t) ** 3
    el.scrollLeft = t < 1 ? start + distance * eased : left
    if (t < 1) {
      slideFrame = requestAnimationFrame(step)
      return
    }
    slideFrame = 0
    finish()
  }
  slideFrame = requestAnimationFrame(step)
  syncTimer = setTimeout(() => {
    if (programmaticTarget !== logical) return
    stopSlide()
    el.scrollLeft = left
    finish()
  }, duration + 40)
}

function emitIndex(next: number) {
  const clamped = Math.max(0, Math.min(Math.max(props.pages.length - 1, 0), next))
  const dir: 1 | -1 = clamped >= index.value ? 1 : -1
  const moved = clamped !== index.value
  index.value = clamped
  touchWindow(clamped)
  touchThumbWindow(clamped)
  if (moved) warmAround(clamped, dir)
  emit('index-change', clamped)
}

function place(next: number, behavior: ScrollBehavior = 'auto') {
  emitIndex(next)
  nextTick(() => scrollToLogicalIndex(index.value, behavior))
}

function nudge(delta: number) {
  if (isVertical.value) return
  cancelSwitchAnchor()
  userMoved = true
  const moved = advanceIndex(index.value, delta, props.snapMode, props.pages.length)
  if (moved.overflow !== 0) {
    emit('edge', moved.overflow)
    return
  }
  place(moved.index, 'smooth')
}

function slide(visual: 'left' | 'right') {
  const forward = props.direction === 'rtl' ? 'left' : 'right'
  nudge(visual === forward ? 1 : -1)
}

function syncFromScroll(snap: boolean) {
  if (syncingFromCode || programmaticTarget !== null || !ready.value) return
  const raw = logicalIndexFromScroll()
  const next = snap ? snapIndex(raw, props.snapMode, props.pages.length) : raw
  emitIndex(next)
  if (snap && next !== raw) {
    scrollToLogicalIndex(next, 'smooth')
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  if (isVertical.value) return
  const tag = (e.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  e.preventDefault()
  slide(e.key === 'ArrowLeft' ? 'left' : 'right')
}

function onWheel(e: WheelEvent) {
  const el = scroller.value
  if (!el || !ready.value) return
  cancelSwitchAnchor()
  userMoved = true
  if (isVertical.value) {
    // 纵向连续滚动交给原生滚动条；停稳后按中线推导当前页，不做整页吸附
    if (wheelTimer) clearTimeout(wheelTimer)
    wheelTimer = setTimeout(() => syncFromScroll(false), 140)
    return
  }
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    e.preventDefault()
    el.scrollLeft += e.deltaY
  }
  if (wheelTimer) clearTimeout(wheelTimer)
  wheelTimer = setTimeout(() => syncFromScroll(true), 140)
}

let lastScrollAt = 0

// True while anything is moving the strip: a drag, a slide, or momentum.
// Growing the strip during a smooth slide makes the browser aim the rest of the
// animation at the wrong offset, so callers wait for this to turn false.
function isScrolling(): boolean {
  return (
    !ready.value ||
    dragging.value ||
    programmaticTarget !== null ||
    performance.now() - lastScrollAt < 160
  )
}

// 竖排：滚动到距上下边界 EDGE_PX 内时沿接缝续接上下一话；同一边界只触发一次，离开后再复位
const EDGE_PX = 120
let lastVerticalEdge: -1 | 1 | 0 = 0

function detectVerticalEdge() {
  const el = scroller.value
  if (!el) return
  const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - EDGE_PX
  const nearTop = el.scrollTop <= EDGE_PX
  if (nearBottom && lastVerticalEdge !== 1) {
    lastVerticalEdge = 1
    emit('edge', 1)
  } else if (nearTop && lastVerticalEdge !== -1) {
    lastVerticalEdge = -1
    emit('edge', -1)
  } else if (!nearBottom && !nearTop) {
    lastVerticalEdge = 0
  }
}

function onScroll() {
  lastScrollAt = performance.now()
  if (!userMoved || !ready.value) return
  syncFromScroll(false)
  if (isVertical.value) detectVerticalEdge()
}

function clearTapTimer() {
  if (!tapTimer) return
  clearTimeout(tapTimer)
  tapTimer = null
}

function onPointerDown(e: PointerEvent) {
  const el = scroller.value
  if (!el || !ready.value) return
  cancelSwitchAnchor()
  stopSlide()
  dragging.value = true
  userMoved = true
  dragStartX = e.clientX
  dragStartY = e.clientY
  dragStartScroll = isVertical.value ? el.scrollTop : el.scrollLeft
  if (tapTimer) {
    clearTapTimer()
    suppressTap = true
  } else {
    suppressTap = false
  }
  el.setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  const el = scroller.value
  if (!el || !dragging.value) return
  if (isVertical.value) {
    el.scrollTop = dragStartScroll - (e.clientY - dragStartY)
  } else {
    el.scrollLeft = dragStartScroll - (e.clientX - dragStartX)
  }
}

function onPointerUp(e: PointerEvent) {
  if (!dragging.value) return
  const dx = Math.abs(e.clientX - dragStartX)
  const dy = Math.abs(e.clientY - dragStartY)
  dragging.value = false
  syncFromScroll(true)
  if (dx > TAP_SLOP || dy > TAP_SLOP) {
    suppressTap = false
    return
  }
  if (suppressTap) {
    suppressTap = false
    return
  }
  const x = e.clientX
  tapTimer = setTimeout(() => {
    tapTimer = null
    emit('tap', x)
  }, TAP_DELAY_MS)
}

function onPointerCancel() {
  dragging.value = false
  clearTapTimer()
  suppressTap = false
}

function markMissing(src: string) {
  if (missingPages.value.includes(src)) return
  missingPages.value = [...missingPages.value, src]
}

function onDblClick(logical: number) {
  viewerApi({
    images: props.pages.map((page) => renderSrc(page)),
    options: { initialViewIndex: logical, navbar: false, title: false },
  })
}

async function prepareStrip(kind: 'replace' | 'append' | 'prepend') {
  const token = ++prepareToken
  const openAt = kind === 'replace' ? openingIndex() : index.value

  if (kind === 'replace') {
    const mine = ++replaceToken
    userMoved = false
    ready.value = false
    resetWarm()
    lastVerticalEdge = 0
    // Slot widths are reserved via frozen aspect ratios, so we can place
    // immediately without waiting for image decode (that was the visible load flash).
    aspects.value = freezeAspects(props.pages)
    emitIndex(openAt)
    await nextTick()
    if (mine !== replaceToken) return
    syncMeasuredAspects()
    await nextTick()
    if (mine !== replaceToken) return
    scrollToLogicalIndex(openAt, 'auto')
    requestAnimationFrame(() => {
      if (mine !== replaceToken) return
      syncMeasuredAspects()
      scrollToLogicalIndex(openAt, 'auto')
      ready.value = true
    })
    // 只把当前页附近几页的图放出来。整话预取（原来这两行）会把四十多张
    // 大图一次拉完，而屏幕上只看得到一两页。
    touchWindow(openAt)
    touchThumbWindow(openAt)
    // 进来先按"往后读"预热几页，接下来几翻不该再看到控件的骨架
    warmAround(openAt, 1)
    return
  }

  // append / prepend: keep current view; only extend aspect table.
  const el = scroller.value
  const vertical = isVertical.value
  const prevScroll = el ? (vertical ? el.scrollTop : el.scrollLeft) : 0
  const prevExtent = el ? (vertical ? el.scrollHeight : el.scrollWidth) : 0
  aspects.value = freezeAspects(props.pages)
  await nextTick()
  if (token !== prepareToken || !el) return
  syncMeasuredAspects()

  if (kind === 'prepend') {
    const grew = (vertical ? el.scrollHeight : el.scrollWidth) - prevExtent
    // A chapter jump may already have chosen a page. Don't drag the view back.
    if (grew !== 0 && programmaticTarget === null) {
      if (vertical) el.scrollTop = prevScroll + grew
      else el.scrollLeft = prevScroll + grew
    }
    scrollToLogicalIndex(programmaticTarget ?? index.value, 'auto')
  } else if (programmaticTarget !== null) {
    scrollToLogicalIndex(programmaticTarget, 'auto')
  } else if (ready.value) {
    const cur = vertical ? el.scrollTop : el.scrollLeft
    if (Math.abs(cur - prevScroll) > 1) {
      if (vertical) el.scrollTop = prevScroll
      else el.scrollLeft = prevScroll
    }
  }
  touchWindow(index.value)
  touchThumbWindow(index.value)
}

watch(
  () => props.pages,
  async (next, prev) => {
    const kind = describePagesChange(prev ?? [], next)
    if (kind === 'same') return
    if (kind === 'append') {
      await prepareStrip('append')
      return
    }
    if (kind === 'prepend') {
      const added = next.length - (prev?.length ?? 0)
      index.value += added
      emit('index-change', index.value)
      await prepareStrip('prepend')
      return
    }
    await prepareStrip('replace')
  },
)

watch(
  () => props.direction,
  async () => {
    // 竖排下方向无意义：方向变化不重排
    if (isVertical.value || !ready.value) return
    await nextTick()
    scrollToLogicalIndex(index.value, 'auto')
  },
)

watch(
  () => props.pages.map((page) => shownSrc(page)).join('\n'),
  async (next, prev) => {
    if (!ready.value || !prev) return
    const nextUrls = next.split('\n')
    const prevUrls = prev.split('\n')
    if (nextUrls.length !== prevUrls.length) return
    if (nextUrls.every((url, i) => url === prevUrls[i])) return
    const anchor = index.value
    const gen = armSwitchAnchor(anchor)
    aspects.value = nextUrls.map((url, i) => pageAspect(url) ?? aspects.value[i] ?? DEFAULT_ASPECT)
    switchTick.value += 1
    settleSwitch(anchor, gen)
  },
)

watch(
  () => props.startAt,
  async () => {
    if (!ready.value) return
    userMoved = false
    await nextTick()
    place(openingIndex(), 'auto')
  },
)

watch(isVertical, async () => {
  if (!ready.value) return
  await nextTick()
  scrollToLogicalIndex(index.value, 'auto')
})

let stripObserver: ResizeObserver | null = null

onMounted(() => {
  window.addEventListener('keydown', onKey)
  syncStripHeight()
  if (scroller.value && typeof ResizeObserver !== 'undefined') {
    stripObserver = new ResizeObserver(() => syncStripHeight())
    stripObserver.observe(scroller.value)
  }
  void prepareStrip('replace')
})

onUnmounted(() => {
  prepareToken += 1
  stopSlide()
  stripObserver?.disconnect()
  window.removeEventListener('keydown', onKey)
  if (wheelTimer) clearTimeout(wheelTimer)
  if (switchTimer) clearTimeout(switchTimer)
  clearTapTimer()
  resetWarm()
})

defineExpose({ nudge, slide, place, index, isScrolling, prefetch: prefetchUrls })
</script>

<template>
  <div class="strip-shell" :class="{ ready }">
    <div
      ref="scroller"
      class="strip"
      :class="{
        rtl: direction === 'rtl',
        'layout-vertical': isVertical,
        'switch-a': switchTick > 0 && switchTick % 2 === 1,
        'switch-b': switchTick > 0 && switchTick % 2 === 0,
        'is-switching': switching,
      }"
      @wheel="onWheel"
      @scroll="onScroll"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    >
      <div
        v-for="(page, i) in pages"
        :key="page"
        class="slot"
        :class="{ 'is-missing': missingPages.includes(shownSrc(page)), 'is-loading': isLoading(page) }"
        :style="slotStyle(i)"
      >
        <p v-if="missingPages.includes(shownSrc(page))" class="missing-note">这一页没有找到</p>
        <template v-else>
          <div
            v-if="backdrop(page) && thumbSlots.has(i)"
            class="slot-thumb"
            :class="{ 'is-done': !isLoading(page) }"
            :style="{ backgroundImage: `url('${backdrop(page)}')` }"
            aria-hidden="true"
          />
          <img
            v-if="nearSlots.has(i)"
            :src="renderSrc(page)"
            :alt="`page-${i + 1}`"
            :fetchpriority="slotPriority(i)"
            draggable="false"
            decoding="async"
            @load="onShownLoad(i, $event)"
            @error="markMissing(shownSrc(page))"
            @dblclick="onDblClick(i)"
          />
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.strip-shell {
  position: relative;
  height: 100%;
  width: 100%;
  background: #1a1518;
}

.strip-shell:not(.ready)::after {
  content: '';
  position: absolute;
  inset: 0;
  background: #1a1518;
  z-index: 1;
}

.strip {
  display: flex;
  flex-direction: row;
  gap: 0;
  height: 100%;
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  background: #1a1518;
  cursor: grab;
  user-select: none;
  touch-action: pan-x;
}

.strip.rtl {
  direction: rtl;
}

/*
 * 竖排连续滚动：flex 纵向堆叠、纵向滚动，不做整页吸附。
 * TODO(vertical): 按滚动方向重算预热半径；dual 对开模式的竖排适配；竖排性能精调。
 */
.strip.layout-vertical {
  flex-direction: column;
  overflow-x: hidden;
  overflow-y: auto;
  touch-action: pan-y;
  /* 防 Android Chrome 在页顶触发下拉刷新 */
  overscroll-behavior-y: contain;
  scroll-snap-type: none;
  /* chrome 收起时第一屏最上面那页的上边缘避开状态栏/刘海 */
  padding-top: env(safe-area-inset-top, 0px);
}

.strip.layout-vertical .slot {
  width: 100%;
  min-width: 0;
  border: 0;
  border-radius: 0;
}

.strip:active {
  cursor: grabbing;
}

.slot {
  position: relative;
  height: 100%;
  width: auto;
  min-width: 0;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: #120e10;
  --skeleton-highlight: rgba(255, 255, 255, 0.1);
}

/* Shimmer only if the page takes longer than 200ms, so quick turns don't flicker */
.slot.is-loading::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    100deg,
    transparent 30%,
    var(--skeleton-highlight) 50%,
    transparent 70%
  );
  background-size: 200% 100%;
  animation:
    skeleton-sweep 1.4s linear infinite,
    skeleton-appear 0s linear 0.2s both;
  pointer-events: none;
}

@keyframes skeleton-appear {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .slot.is-loading::before {
    display: none;
  }
}

.slot.is-missing {
  background: #6e676b;
  min-width: 42vh;
}

.missing-note {
  margin: 0;
  padding: 24px;
  color: #fff7f9;
  font-size: 16px;
  text-align: center;
}

/* 大图到之前垫的 360px 缩略图：位置、尺寸与大图一致，真图加载完就淡出 */
.slot-thumb {
  position: absolute;
  inset: 0;
  background-position: center;
  background-repeat: no-repeat;
  background-size: contain;
  opacity: 0.92;
  transition: opacity 260ms ease;
  pointer-events: none;
}

.slot-thumb.is-done {
  opacity: 0;
}

.slot img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  pointer-events: auto;
}

/* 两个同样的动画交替使用，每次切换都能重新播放 */
.strip.switch-a {
  animation: strip-switch-a 160ms ease-out;
}

.strip.switch-b {
  animation: strip-switch-b 160ms ease-out;
}

/* Horizontal RTL scroll anchoring fights the manual re-snap while page widths change. */
.strip.is-switching {
  overflow-anchor: none;
}

@keyframes strip-switch-a {
  from {
    opacity: 0.35;
  }
  to {
    opacity: 1;
  }
}

@keyframes strip-switch-b {
  from {
    opacity: 0.35;
  }
  to {
    opacity: 1;
  }
}
</style>

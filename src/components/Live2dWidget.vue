<script setup lang="ts">
/**
 * 站内看板娘：用 pixi-live2d-display 在右下角渲染自己的 Cubism 3/4 模型。
 *
 * - 模型、表情、动作都来自 public/live2d/nanakaoru/
 * - 点击随机换表情 + 说话，拖拽可换位置，位置和隐藏状态记在 localStorage
 * - 阅读页（hiddenRoutes）自动收起，窄屏等比缩小
 * - pixi 与 live2d 插件按需动态加载，不拖慢首屏
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import type { Application } from 'pixi.js'
import type { Live2DModel } from 'pixi-live2d-display/cubism4'
import { live2dConfig } from '@/live2d/config'

const HIDDEN_KEY = 'nanatokaoru:live2d:hidden'
const POS_KEY = 'nanatokaoru:live2d:position'

const route = useRoute()
const widgetEl = ref<HTMLDivElement | null>(null)
const hostEl = ref<HTMLDivElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)

const bubble = ref('')
const hidden = ref(readBool(HIDDEN_KEY))
const detail = ref(false)
const failed = ref(false)
/** 窄屏滚动时把看板娘压淡，别抢正文 */
const scrolling = ref(false)
/** 渲染状态，同时写到 data-state 上，方便排查线上加载问题 */
const state = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
/** 是否已经拉起渲染：手机与省流量模式下先不拉，等用户点「看板娘」再说 */
const started = ref(false)

const pos = ref<{ left: number; top: number } | null>(readPos())

const app = shallowRef<Application | null>(null)
const model = shallowRef<Live2DModel | null>(null)
const naturalSize = { width: 0, height: 0 }

let destroyed = false
let resizeObserver: ResizeObserver | null = null
let bubbleTimer: number | undefined
let idleTimer: number | undefined
let idleHideTimer: number | undefined
let dragStart: { x: number; y: number; left: number; top: number } | null = null
let dragMoved = false

const hideOnThisRoute = computed(() => live2dConfig.hiddenRoutes.includes(String(route.name ?? '')))
const visible = computed(() => !hidden.value && !failed.value && !hideOnThisRoute.value)

const widgetStyle = computed(() => {
  if (pos.value) {
    return {
      left: `${pos.value.left}px`,
      top: `${pos.value.top}px`,
      right: 'auto',
      bottom: 'auto',
      '--live2d-width': `${live2dConfig.width}px`,
      '--live2d-height': `${live2dConfig.height}px`,
    }
  }
  return {
    '--live2d-width': `${live2dConfig.width}px`,
    '--live2d-height': `${live2dConfig.height}px`,
  }
})

function readBool(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function readPos(): { left: number; top: number } | null {
  try {
    const raw = window.localStorage.getItem(POS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { left?: unknown; top?: unknown }
    if (typeof parsed.left !== 'number' || typeof parsed.top !== 'number') return null
    return { left: parsed.left, top: parsed.top }
  } catch {
    return null
  }
}

function persist(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* 隐私模式下写不进去就算了 */
  }
}

function speak(text: string, duration = live2dConfig.bubbleDuration) {
  window.clearTimeout(bubbleTimer)
  bubble.value = text
  bubbleTimer = window.setTimeout(() => {
    bubble.value = ''
  }, duration * (detail.value ? 2 : 1))
}

function randomOf<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)]
}

/** 点一下：随机表情 + 动作 + 台词 */
function react() {
  const reaction = randomOf(live2dConfig.reactions)
  speak(reaction.text)
  const current = model.value
  if (!current) return
  if (reaction.expression) void current.expression(reaction.expression)
  if (reaction.motion) void current.motion(reaction.motion)
}

function layout() {
  const appInstance = app.value
  const current = model.value
  if (!appInstance || !current) return
  const { width, height } = appInstance.renderer.screen
  if (!width || !height || !naturalSize.width || !naturalSize.height) return
  const scale = Math.min(width / naturalSize.width, height / naturalSize.height) * live2dConfig.zoom
  current.scale.set(scale)
  current.anchor.set(0.5, 1)
  current.x = width / 2
  current.y = height
}

/**
 * Cubism Core 是 202KB 的运行时，只有真要渲染时才需要。原来放在 index.html 里
 * 每个路由都得下，现在改成第一次拉起看板娘时再插 script。
 */
let corePromise: Promise<void> | null = null

function ensureCubismCore(): Promise<void> {
  if (window.Live2DCubismCore) return Promise.resolve()
  if (corePromise) return corePromise

  corePromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = '/vendor/live2dcubismcore.min.js'
    script.async = true
    script.onload = () => {
      if (window.Live2DCubismCore) resolve()
      else reject(new Error('Cubism Core 已加载但没有挂到 window 上'))
    }
    script.onerror = () => reject(new Error('Cubism Core 脚本请求失败'))
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    corePromise = null
    throw error
  })

  return corePromise
}

async function mountStage() {
  if (!canvasEl.value || !hostEl.value || app.value || destroyed) return

  await ensureCubismCore()
  if (destroyed) return

  const [{ Application, Ticker }, { Live2DModel: Live2DModelClass }] = await Promise.all([
    import('pixi.js'),
    import('pixi-live2d-display/cubism4'),
  ])
  if (destroyed) return

  Live2DModelClass.registerTicker(Ticker)

  const appInstance = new Application({
    view: canvasEl.value,
    backgroundAlpha: 0,
    antialias: true,
    autoDensity: true,
    autoStart: false,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    width: hostEl.value.clientWidth || live2dConfig.width,
    height: hostEl.value.clientHeight || live2dConfig.height,
  })
  app.value = appInstance

  const live2dModel = await Live2DModelClass.from(live2dConfig.modelUrl, {
    autoInteract: false,
    idleMotionGroup: live2dConfig.idleMotionGroup,
  })
  if (destroyed) {
    live2dModel.destroy()
    appInstance.destroy(false, { children: true, texture: true, baseTexture: true })
    app.value = null
    return
  }

  naturalSize.width = live2dModel.width
  naturalSize.height = live2dModel.height
  live2dModel.interactive = false
  appInstance.stage.addChild(live2dModel)
  model.value = live2dModel
  layout()
  appInstance.ticker.start()
}

function observeSize() {
  if (!hostEl.value || !app.value) return
  resizeObserver = new ResizeObserver(() => {
    const appInstance = app.value
    const host = hostEl.value
    if (!appInstance || !host) return
    const width = Math.max(1, Math.round(host.clientWidth))
    const height = Math.max(1, Math.round(host.clientHeight))
    appInstance.renderer.resize(width, height)
    layout()
  })
  resizeObserver.observe(hostEl.value)
}

function onVisibilityChange() {
  const appInstance = app.value
  if (!appInstance) return
  if (document.hidden) appInstance.ticker.stop()
  else appInstance.ticker.start()
}

function startIdleTalk() {
  window.clearInterval(idleTimer)
  window.clearTimeout(idleHideTimer)
  if (!live2dConfig.idleTalkInterval) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  idleTimer = window.setInterval(() => {
    if (document.hidden || hidden.value || hideOnThisRoute.value || bubble.value) return
    speak(randomOf(live2dConfig.idleLines), live2dConfig.bubbleDuration)
    idleHideTimer = window.setTimeout(() => {
      if (model.value) void model.value.motion('Nod')
    }, 400)
  }, live2dConfig.idleTalkInterval)
}

function hide() {
  hidden.value = true
  bubble.value = ''
  persist(HIDDEN_KEY, '1')
}

function show() {
  hidden.value = false
  persist(HIDDEN_KEY, '0')
  void mountStage().then(() => {
    layout()
    speak('我回来啦。')
  })
}

function clampPosition(left: number, top: number) {
  const rect = widgetEl.value?.getBoundingClientRect()
  const width = rect?.width || live2dConfig.width
  const height = rect?.height || live2dConfig.height
  const maxLeft = Math.max(0, window.innerWidth - width)
  const maxTop = Math.max(0, window.innerHeight - height)
  return {
    left: Math.round(Math.min(Math.max(0, left), maxLeft)),
    top: Math.round(Math.min(Math.max(0, top), maxTop)),
  }
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  const rect = widgetEl.value?.getBoundingClientRect()
  if (!rect) return
  dragStart = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top }
  dragMoved = false
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!dragStart) return
  const dx = event.clientX - dragStart.x
  const dy = event.clientY - dragStart.y
  if (!dragMoved && Math.hypot(dx, dy) < 4) return
  dragMoved = true
  pos.value = clampPosition(dragStart.left + dx, dragStart.top + dy)
}

function onPointerUp(event: PointerEvent) {
  if (!dragStart) return
  ;(event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId)
  const moved = dragMoved
  dragStart = null
  dragMoved = false
  if (moved && pos.value) {
    persist(POS_KEY, JSON.stringify(pos.value))
    return
  }
  react()
}

function onWindowResize() {
  if (pos.value) pos.value = clampPosition(pos.value.left, pos.value.top)
  layout()
}

let scrollTimer: number | undefined

function onScroll() {
  if (window.innerWidth > 720) return
  if (!scrolling.value) scrolling.value = true
  window.clearTimeout(scrollTimer)
  scrollTimer = window.setTimeout(() => {
    scrolling.value = false
  }, 700)
}

function boot() {
  if (started.value) return
  started.value = true
  state.value = 'loading'
  void nextTick().then(() => mountStage())
    .then(() => {
      if (destroyed || !app.value) return
      state.value = 'ready'
      observeSize()
      startIdleTalk()
      window.setTimeout(() => {
        if (!destroyed && !hidden.value) speak('欢迎回来。')
      }, 1600)
    })
    .catch((error: unknown) => {
      failed.value = true
      state.value = 'error'
      console.warn('[live2d] 模型加载失败', error)
    })
}

/** 角落里那颗「看板娘」药丸：还没拉起就拉起，被藏起来就放回来 */
function reopen() {
  if (hidden.value) show()
  boot()
}

onMounted(() => {
  if (hidden.value) return
  // 手机和「省流量」模式不主动拉：pixi + cubism 约 96KB gzip，外加模型贴图，
  // 为角落里 132px 大的装饰花这些流量不值；点一下角落的「看板娘」再加载。
  const savedData =
    (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData === true
  const deferToTap = window.innerWidth <= 720 || savedData

  if (!deferToTap) {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(boot, { timeout: 2500 })
    } else {
      window.setTimeout(boot, 800)
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('resize', onWindowResize)
  window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  destroyed = true
  window.clearTimeout(bubbleTimer)
  window.clearInterval(idleTimer)
  window.clearTimeout(idleHideTimer)
  window.clearTimeout(scrollTimer)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('resize', onWindowResize)
  window.removeEventListener('scroll', onScroll)
  resizeObserver?.disconnect()
  resizeObserver = null
  model.value?.destroy()
  model.value = null
  app.value?.destroy(false, { children: true, texture: true, baseTexture: true })
  app.value = null
})
</script>

<template>
  <div
    v-if="visible && started"
    ref="widgetEl"
    class="live2d-widget"
    :class="{ 'is-faded': scrolling }"
    :style="widgetStyle"
    :data-state="state"
  >
    <div
      ref="hostEl"
      class="live2d-body"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <canvas ref="canvasEl" class="live2d-canvas" role="img" aria-label="看板娘：奈奈" />
      <button type="button" class="live2d-hide" aria-label="隐藏看板娘" title="隐藏看板娘" @pointerdown.stop @click.stop="hide">
        ×
      </button>
    </div>
    <Transition name="live2d-bubble">
      <p v-if="bubble" class="live2d-bubble" @click="detail = !detail">{{ bubble }}</p>
    </Transition>
  </div>

  <button
    v-else-if="!hideOnThisRoute && !failed && (hidden || !started)"
    type="button"
    class="live2d-reopen"
    :title="hidden ? '叫回看板娘' : '点一下叫出看板娘'"
    @click="reopen"
  >
    看板娘
  </button>
</template>

<style scoped>
.live2d-widget {
  position: fixed;
  right: 12px;
  bottom: 8px;
  z-index: 30;
  width: var(--live2d-width, 300px);
  height: var(--live2d-height, 430px);
  pointer-events: none;
  transition: opacity 240ms ease;
}

.live2d-widget.is-faded {
  opacity: 0.28;
}

.live2d-body {
  position: relative;
  width: 100%;
  height: 100%;
  pointer-events: auto;
  cursor: grab;
  touch-action: none;
  filter: drop-shadow(0 10px 18px rgba(60, 20, 40, 0.22));
}

.live2d-body:active {
  cursor: grabbing;
}

.live2d-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.live2d-hide {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: var(--radius-circle);
  background: rgba(36, 16, 26, 0.55);
  color: #fff;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transition: opacity 160ms ease;
}

.live2d-body:hover .live2d-hide,
.live2d-hide:focus-visible {
  opacity: 1;
}

.live2d-bubble {
  position: absolute;
  right: calc(100% - 34px);
  top: 26px;
  width: 214px;
  max-width: 230px;
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--radius-xl);
  background: var(--color-surface, #fff);
  color: var(--color-text, #2c1a24);
  box-shadow: 0 8px 22px rgba(60, 20, 40, 0.18);
  font-size: 13px;
  line-height: 1.6;
  pointer-events: auto;
  cursor: pointer;
}

.live2d-bubble::after {
  content: '';
  position: absolute;
  right: -6px;
  bottom: 14px;
  width: 12px;
  height: 12px;
  background: inherit;
  transform: rotate(45deg);
  border-radius: var(--radius-xs);
}

.live2d-bubble-enter-active,
.live2d-bubble-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms ease;
}

.live2d-bubble-enter-from,
.live2d-bubble-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

.live2d-reopen {
  position: fixed;
  right: 12px;
  bottom: 12px;
  z-index: 30;
  min-height: var(--ctl-h-compact);
  padding: 6px 14px;
  border: 1px solid var(--color-border, rgba(176, 61, 110, 0.35));
  border-radius: var(--radius-pill);
  background: var(--color-surface, #fff);
  color: var(--color-accent, #b03d6e);
  font-size: 12px;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(60, 20, 40, 0.16);
}

@media (max-width: 720px) {
  .live2d-widget {
    right: 4px;
    bottom: 4px;
    width: 132px;
    height: 184px;
  }

  .live2d-bubble {
    right: 4px;
    top: auto;
    bottom: calc(100% - 6px);
    width: 168px;
    max-width: 60vw;
    font-size: 12px;
  }

  .live2d-bubble::after {
    right: 20px;
    bottom: -5px;
  }

  .live2d-hide {
    opacity: 0.75;
  }

  .live2d-reopen {
    right: 8px;
    bottom: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .live2d-widget,
  .live2d-bubble-enter-active,
  .live2d-bubble-leave-active {
    transition: none;
  }
}
</style>

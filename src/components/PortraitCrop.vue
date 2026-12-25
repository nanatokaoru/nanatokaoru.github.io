<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { clampOffset, coverScale } from '@/data/portraitCrop'

const props = defineProps<{ file: File }>()
const emit = defineEmits<{ cancel: []; confirm: [file: File] }>()

const frameRef = ref<HTMLElement | null>(null)
const source = ref<HTMLImageElement | null>(null)
const url = URL.createObjectURL(props.file)
const zoom = ref(1)
const offsetX = ref(0)
const offsetY = ref(0)
const natural = ref({ w: 0, h: 0 })
const frame = ref({ w: 240, h: 320 })
const ready = ref(false)
const failed = ref(false)
const exporting = ref(false)

const scale = computed(() => coverScale(natural.value.w, natural.value.h, frame.value.w, frame.value.h) * zoom.value)
const imageStyle = computed(() => ({
  width: `${natural.value.w * scale.value}px`,
  height: `${natural.value.h * scale.value}px`,
  transform: `translate(${offsetX.value}px, ${offsetY.value}px)`,
}))

function measure() {
  const box = frameRef.value?.getBoundingClientRect()
  if (!box || box.width < 1 || box.height < 1) return
  frame.value = { w: box.width, h: box.height }
}

function place(nextZoom: number, anchorX = frame.value.w / 2, anchorY = frame.value.h / 2) {
  const previous = scale.value
  const clampedZoom = Math.min(3, Math.max(1, nextZoom))
  const imageX = previous > 0 ? (anchorX - offsetX.value) / previous : 0
  const imageY = previous > 0 ? (anchorY - offsetY.value) / previous : 0
  zoom.value = clampedZoom
  const next = scale.value
  const width = natural.value.w * next
  const height = natural.value.h * next
  offsetX.value = clampOffset(anchorX - imageX * next, frame.value.w, width)
  offsetY.value = clampOffset(anchorY - imageY * next, frame.value.h, height)
}

function onLoad(event: Event) {
  const image = event.target as HTMLImageElement
  source.value = image
  natural.value = { w: image.naturalWidth, h: image.naturalHeight }
  if (image.naturalWidth < 1 || image.naturalHeight < 1) {
    failed.value = true
    return
  }
  measure()
  ready.value = true
  const width = image.naturalWidth * scale.value
  const height = image.naturalHeight * scale.value
  offsetX.value = clampOffset((frame.value.w - width) / 2, frame.value.w, width)
  offsetY.value = clampOffset((frame.value.h - height) / 2, frame.value.h, height)
}

function onPointerDown(event: PointerEvent) {
  if (!ready.value) return
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  const startX = event.clientX
  const startY = event.clientY
  const originX = offsetX.value
  const originY = offsetY.value
  const width = natural.value.w * scale.value
  const height = natural.value.h * scale.value
  function move(ev: PointerEvent) {
    offsetX.value = clampOffset(originX + ev.clientX - startX, frame.value.w, width)
    offsetY.value = clampOffset(originY + ev.clientY - startY, frame.value.h, height)
  }
  function up() {
    target.removeEventListener('pointermove', move)
    target.removeEventListener('pointerup', up)
    target.removeEventListener('pointercancel', up)
  }
  target.addEventListener('pointermove', move)
  target.addEventListener('pointerup', up)
  target.addEventListener('pointercancel', up)
}

function onWheel(event: WheelEvent) {
  if (!ready.value || !frameRef.value) return
  const box = frameRef.value.getBoundingClientRect()
  const step = event.deltaY > 0 ? -0.08 : 0.08
  place(zoom.value + step, event.clientX - box.left, event.clientY - box.top)
}

function onZoomInput(event: Event) {
  place(Number((event.target as HTMLInputElement).value))
}

async function confirmCrop() {
  const image = source.value
  if (!image || !ready.value || exporting.value) return
  exporting.value = true
  const outW = 600
  const outH = 800
  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    exporting.value = false
    failed.value = true
    return
  }
  const ratio = outW / frame.value.w
  ctx.drawImage(
    image,
    offsetX.value * ratio,
    offsetY.value * ratio,
    natural.value.w * scale.value * ratio,
    natural.value.h * scale.value * ratio,
  )
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  exporting.value = false
  if (!blob) {
    failed.value = true
    return
  }
  emit('confirm', new File([blob], 'card.jpg', { type: 'image/jpeg' }))
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('cancel')
}

watch(zoom, () => {
  if (!ready.value) return
  const width = natural.value.w * scale.value
  const height = natural.value.h * scale.value
  offsetX.value = clampOffset(offsetX.value, frame.value.w, width)
  offsetY.value = clampOffset(offsetY.value, frame.value.h, height)
})

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => {
  window.removeEventListener('keydown', onKey)
  URL.revokeObjectURL(url)
})
</script>

<template>
  <div class="crop-backdrop" role="presentation" @click.self="emit('cancel')">
    <div class="crop-dialog" role="dialog" aria-modal="true" aria-labelledby="crop-title">
      <h2 id="crop-title">剪裁卡片图片</h2>
      <p class="hint muted">拖动调整位置。滑块或滚轮可以放大，取景框和角色卡片一样是竖图。</p>
      <div
        ref="frameRef"
        class="crop-frame"
        @pointerdown="onPointerDown"
        @wheel.prevent="onWheel"
      >
        <img v-if="!failed" :src="url" alt="" draggable="false" :style="imageStyle" @load="onLoad" />
        <p v-else class="hint">这张图片打不开。</p>
      </div>
      <label class="zoom">
        放大
        <input
          :value="zoom"
          type="range"
          min="1"
          max="3"
          step="0.01"
          aria-label="放大"
          :disabled="!ready"
          @input="onZoomInput"
        />
      </label>
      <div class="crop-actions">
        <button type="button" class="btn" :disabled="!ready || exporting" @click="confirmCrop">使用这张</button>
        <button type="button" class="text-btn" @click="emit('cancel')">取消</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.crop-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(59, 42, 51, 0.46);
}

.crop-dialog {
  width: min(100%, 420px);
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
}

.crop-dialog h2 {
  margin: 0 0 6px;
  font-size: 18px;
}

.crop-frame {
  position: relative;
  width: min(240px, 70vw);
  aspect-ratio: 3 / 4;
  margin: 12px auto;
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--color-frame);
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.crop-frame:active {
  cursor: grabbing;
}

.crop-frame img {
  position: absolute;
  left: 0;
  top: 0;
  max-width: none;
  pointer-events: none;
}

.zoom {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  margin-bottom: 14px;
}

.crop-actions {
  display: flex;
  gap: 16px;
  align-items: center;
}
</style>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { BLANK, type ProfileField, type WorldCharacter } from '@/data/world'

const props = defineProps<{
  character: WorldCharacter
  prev: WorldCharacter
  next: WorldCharacter
  index: number
  total: number
  nameOf: (id: string) => string
}>()

const emit = defineEmits<{
  close: []
  open: [id: string]
}>()

const panel = ref<HTMLElement | null>(null)
const body = ref<HTMLElement | null>(null)

const filled = (fields: ProfileField[]) => fields.filter((f) => f.value && f.value !== BLANK)

const sections = computed(() => [
  { title: '性格特质', fields: filled(props.character.personality) },
  { title: '动机与目标', fields: filled(props.character.motives) },
  { title: '能力与弱点', fields: filled(props.character.abilities) },
])

const BODY_STATS = ['身高', '体重', '三围']

const basics = computed(() =>
  props.character.basics.filter(
    (field) => BODY_STATS.includes(field.label) || (field.value && field.value !== BLANK),
  ),
)
const sheets = computed(() => {
  const list = props.character.sheets
  if (list?.length) return list
  const legacy = (props.character as WorldCharacter & { sheet?: string }).sheet
  if (legacy) return [{ label: '三视图', src: legacy }]
  return []
})
const hasSheets = computed(() => sheets.value.length > 0)
const activeSheetIndex = ref(0)
const activeSheet = computed(() => sheets.value[activeSheetIndex.value] ?? null)

const lightboxIndex = ref<number | null>(null)
const lightboxOpen = computed(() => lightboxIndex.value !== null)
const lightboxSheet = computed(() =>
  lightboxIndex.value == null ? null : (sheets.value[lightboxIndex.value] ?? null),
)

let swipeX: number | null = null

function selectSheet(index: number) {
  if (index < 0 || index >= sheets.value.length) return
  activeSheetIndex.value = index
}

function openLightbox(index = activeSheetIndex.value) {
  if (!sheets.value[index]) return
  lightboxIndex.value = index
}

function closeLightbox() {
  lightboxIndex.value = null
  swipeX = null
}

function stepLightbox(delta: number) {
  const count = sheets.value.length
  if (!count || lightboxIndex.value == null) return
  const next = (lightboxIndex.value + delta + count) % count
  lightboxIndex.value = next
  activeSheetIndex.value = next
}

function onLightboxPointerDown(event: PointerEvent) {
  swipeX = event.clientX
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onLightboxPointerUp(event: PointerEvent) {
  if (swipeX == null) return
  const dx = event.clientX - swipeX
  swipeX = null
  if (Math.abs(dx) < 40) return
  stepLightbox(dx < 0 ? 1 : -1)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (lightboxOpen.value) {
      event.preventDefault()
      closeLightbox()
    } else {
      emit('close')
    }
    return
  }
  if (event.key === 'ArrowLeft') emit('open', props.prev.id)
  else if (event.key === 'ArrowRight') emit('open', props.next.id)
}

watch(
  () => props.character.id,
  () => {
    activeSheetIndex.value = 0
    closeLightbox()
    if (body.value) body.value.scrollTop = 0
  },
)

onMounted(() => {
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeydown)
  void nextTick(() => panel.value?.focus())
})

onUnmounted(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div
      ref="panel"
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="character-dialog-title"
      tabindex="-1"
    >
      <header class="head">
        <div class="head-text">
          <p class="eyebrow muted">{{ character.group }} · {{ index + 1 }} / {{ total }}</p>
          <h2 id="character-dialog-title" class="name display-title">{{ character.name }}</h2>
          <p class="tagline muted">{{ character.line }}</p>
        </div>
        <button type="button" class="close" aria-label="关闭" @click="emit('close')">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>

      <div ref="body" class="body" :class="{ 'has-art': hasSheets }">
        <div v-if="activeSheet" class="art-stage">
          <figure class="turnaround">
            <button
              type="button"
              class="turnaround-open"
              :aria-label="`查看大图：${activeSheet.label || '三视图'}`"
              @click="openLightbox(activeSheetIndex)"
            >
              <img
                :src="activeSheet.src"
                :alt="`${character.name}的${activeSheet.label || '三视图'}`"
              />
            </button>
            <figcaption class="muted">{{ activeSheet.label || '三视图' }} · 点击看大图</figcaption>
          </figure>
          <div v-if="sheets.length > 1" class="thumbs" aria-label="切换角色视图">
            <button
              v-for="(item, sheetIndex) in sheets"
              :key="`${item.src}-${sheetIndex}`"
              type="button"
              class="thumb"
              :class="{ active: sheetIndex === activeSheetIndex }"
              :aria-pressed="sheetIndex === activeSheetIndex"
              @click="selectSheet(sheetIndex)"
            >
              <img :src="item.src" :alt="item.label || `${character.name}的视图`" />
              <span class="thumb-label muted">{{ item.label || '三视图' }}</span>
            </button>
          </div>
        </div>

        <div class="dossier">
          <div v-if="!hasSheets" class="portrait">
            <span class="portrait-initial display-title">{{ character.name.slice(0, 1) }}</span>
            <span class="portrait-note muted">立绘待补充</span>
          </div>
          <dl v-if="basics.length" class="facts">
            <div v-for="field in basics" :key="field.label" class="fact">
              <dt>{{ field.label }}</dt>
              <dd>{{ field.value }}</dd>
            </div>
          </dl>

          <section class="block">
            <h3 class="block-title">背景故事</h3>
            <p class="story">{{ character.background }}</p>
          </section>

          <section v-for="section in sections" :key="section.title" class="block">
            <h3 class="block-title">{{ section.title }}</h3>
            <dl v-if="section.fields.length" class="rows">
              <div v-for="field in section.fields" :key="field.label" class="row">
                <dt>{{ field.label }}</dt>
                <dd>{{ field.value }}</dd>
              </div>
            </dl>
            <p v-else class="empty muted">档案未写</p>
          </section>

          <section class="block">
            <h3 class="block-title">与其他角色的关系</h3>
            <ul v-if="character.relations.length" class="relations">
              <li v-for="(rel, index) in character.relations" :key="`${rel.targetId}-${index}`">
                <button type="button" class="rel-name" @click="emit('open', rel.targetId)">
                  {{ nameOf(rel.targetId) }}
                </button>
                <span class="rel-text">{{ rel.text }}</span>
              </li>
            </ul>
            <p v-else class="empty muted">档案未写</p>
          </section>
        </div>
      </div>

      <footer class="foot">
        <button type="button" class="step" @click="emit('open', prev.id)">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 6l-6 6 6 6" />
          </svg>
          <span class="step-text">
            <span class="step-label muted">上一个</span>
            <span class="step-name">{{ prev.name }}</span>
          </span>
        </button>
        <button type="button" class="step step-next" @click="emit('open', next.id)">
          <span class="step-text">
            <span class="step-label muted">下一个</span>
            <span class="step-name">{{ next.name }}</span>
          </span>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 6l6 6-6 6" />
          </svg>
        </button>
      </footer>
    </div>

    <div
      v-if="lightboxSheet"
      class="lightbox"
      role="dialog"
      aria-modal="true"
      :aria-label="lightboxSheet.label || '角色视图'"
      @click.self="closeLightbox"
      @pointerdown="onLightboxPointerDown"
      @pointerup="onLightboxPointerUp"
    >
      <button type="button" class="lightbox-close" aria-label="关闭大图" @click="closeLightbox">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <img :src="lightboxSheet.src" :alt="lightboxSheet.label || `${character.name}的视图`" draggable="false" />
      <p class="lightbox-caption">{{ lightboxSheet.label || '三视图' }}</p>
      <button
        v-if="sheets.length > 1"
        type="button"
        class="lightbox-nav lightbox-prev"
        aria-label="上一套"
        @click.stop="stepLightbox(-1)"
      >
        ‹
      </button>
      <button
        v-if="sheets.length > 1"
        type="button"
        class="lightbox-nav lightbox-next"
        aria-label="下一套"
        @click.stop="stepLightbox(1)"
      >
        ›
      </button>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2.5vh 2.5vw;
  background: rgba(59, 42, 51, 0.38);
}

.sheet {
  display: flex;
  flex-direction: column;
  /* Use the empty desktop margins: gallery needs width, dossier needs height. */
  width: min(1400px, 96vw);
  height: min(92dvh, 960px);
  overflow: hidden;
  border-radius: 16px;
  background: var(--color-surface);
  box-shadow: 0 24px 60px rgba(59, 42, 51, 0.22);
  outline: none;
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex: none;
  padding: 18px 28px 14px;
  border-bottom: 1px solid var(--color-frame);
}

.eyebrow {
  font-size: 12px;
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
}

.name {
  margin: 4px 0 2px;
  font-size: clamp(24px, 3vw, 30px);
  line-height: 1.25;
}

.tagline {
  font-size: 14px;
}

.close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  margin: -4px -8px 0 0;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
  transition: background var(--motion-duration) ease, color var(--motion-duration) ease;
}

.close:hover {
  background: var(--color-frame);
  color: var(--color-text);
}

.body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr;
  gap: 0;
  padding: 0;
  overflow: hidden;
  overscroll-behavior: contain;
}

.body.has-art {
  grid-template-columns: minmax(0, 1.25fr) minmax(340px, 0.85fr);
}

.art-stage {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
  padding: 20px 12px 20px 24px;
  background: linear-gradient(180deg, var(--color-surface) 0%, var(--color-bg) 100%);
  border-right: 1px solid var(--color-frame);
}

.turnaround {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  margin: 0;
  padding: 12px;
  border-radius: var(--radius-card);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
}

.turnaround-open {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  width: 100%;
  padding: 0;
  border: none;
  background: transparent;
  cursor: zoom-in;
}

.turnaround-open img {
  display: block;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
}

.turnaround figcaption {
  flex: none;
  margin-top: 10px;
  font-size: 12px;
  text-align: center;
}

.thumbs {
  flex: none;
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 0 4px 2px;
  overscroll-behavior-x: contain;
}

.thumb {
  flex: 0 0 auto;
  width: 88px;
  padding: 6px;
  border: none;
  border-radius: 10px;
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  cursor: pointer;
  text-align: center;
}

.thumb.active {
  box-shadow: inset 0 0 0 2px var(--color-accent);
}

.thumb img {
  display: block;
  width: 100%;
  height: 64px;
  object-fit: cover;
  pointer-events: none;
  border-radius: 6px;
}

.thumb-label {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dossier {
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 20px 28px 28px;
}

.lightbox {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 48px 24px 28px;
  background: rgba(20, 14, 18, 0.88);
  touch-action: pan-y;
  user-select: none;
}

.lightbox img {
  max-width: min(1200px, 100%);
  max-height: min(82dvh, 100%);
  object-fit: contain;
  pointer-events: none;
}

.lightbox-caption {
  color: #f5efe8;
  font-size: 14px;
}

.lightbox-close {
  position: absolute;
  top: 16px;
  right: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  cursor: pointer;
}

.lightbox-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 28px;
  line-height: 1;
  cursor: pointer;
}

.lightbox-prev {
  left: 12px;
}

.lightbox-next {
  right: 12px;
}

.portrait {
  width: min(160px, 40%);
  aspect-ratio: 3 / 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-bottom: 18px;
  border-radius: var(--radius-card);
  background: var(--color-frame);
}

.portrait-initial {
  font-size: 56px;
  color: var(--color-muted);
  opacity: 0.55;
}

.portrait-note {
  font-size: 12px;
}

.facts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
  gap: 10px 16px;
  margin: 0 0 22px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--color-frame);
}

.fact dt {
  font-size: 12px;
  color: var(--color-muted);
  letter-spacing: 0.04em;
}

.fact dd {
  margin: 2px 0 0;
  font-size: 14px;
  line-height: 1.55;
}

.block + .block {
  margin-top: 26px;
}

.block-title {
  margin-bottom: 10px;
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text);
}

.story {
  font-size: 15px;
  line-height: 1.85;
  max-width: 65ch;
}

.rows {
  margin: 0;
  border-top: 1px solid var(--color-frame);
}

.row {
  display: grid;
  grid-template-columns: 5.5em minmax(0, 1fr);
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid var(--color-frame);
  font-size: 14px;
  line-height: 1.6;
}

.row dt {
  color: var(--color-muted);
}

.row dd {
  margin: 0;
}

.empty {
  font-size: 14px;
}

.relations {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--color-frame);
}

.relations li {
  display: grid;
  grid-template-columns: 6.5em minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 9px 0;
  border-bottom: 1px solid var(--color-frame);
  font-size: 14px;
  line-height: 1.6;
}

.rel-name {
  justify-self: start;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-accent-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.rel-name:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.rel-text {
  color: var(--color-text);
}

.foot {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-top: 1px solid var(--color-frame);
  background: var(--color-bg);
}

.step {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  max-width: 50%;
  padding: 6px 12px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background var(--motion-duration) ease, color var(--motion-duration) ease;
}

.step:hover {
  background: var(--color-surface);
  color: var(--color-accent-ink);
}

.step-next {
  text-align: right;
}

.step-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.step-label {
  font-size: 11px;
  letter-spacing: 0.06em;
}

.step-name {
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dialog-enter-active,
.dialog-leave-active {
  transition: opacity 200ms ease;
}

.dialog-enter-active .sheet,
.dialog-leave-active .sheet {
  transition: transform 240ms var(--motion-ease);
}

.dialog-enter-from,
.dialog-leave-to {
  opacity: 0;
}

.dialog-enter-from .sheet,
.dialog-leave-to .sheet {
  transform: translateY(12px) scale(0.98);
}

@media (max-width: 900px) {
  .body.has-art {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }

  .art-stage {
    border-right: none;
    border-bottom: 1px solid var(--color-frame);
    padding: 16px 16px 12px;
    min-height: min(48vh, 420px);
  }

  .turnaround {
    min-height: min(38vh, 340px);
  }

  .dossier {
    overflow: visible;
    padding: 18px 20px 24px;
  }
}

@media (max-width: 720px) {
  .dialog-enter-from .sheet,
  .dialog-leave-to .sheet {
    transform: translateY(24px);
  }

  .overlay {
    align-items: flex-end;
    padding: 0;
  }

  .sheet {
    width: 100%;
    height: 90dvh;
    border-radius: 16px 16px 0 0;
  }

  .head {
    padding: 16px 18px 12px;
  }

  .art-stage {
    min-height: min(42vh, 360px);
    padding: 14px 14px 10px;
  }

  .turnaround {
    min-height: min(32vh, 280px);
  }

  .thumb {
    width: 72px;
  }

  .thumb img {
    height: 52px;
  }

  .portrait-initial {
    font-size: 32px;
  }

  .portrait-note {
    display: none;
  }

  .foot {
    padding: 10px 12px calc(10px + env(safe-area-inset-bottom, 0px));
  }
}

@media (prefers-reduced-motion: reduce) {
  .dialog-enter-from .sheet,
  .dialog-leave-to .sheet {
    transform: none;
  }
}
</style>

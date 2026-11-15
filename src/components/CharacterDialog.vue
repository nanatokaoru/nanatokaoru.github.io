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
const sheet = computed(() => props.character.sheet || '')

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
  else if (event.key === 'ArrowLeft') emit('open', props.prev.id)
  else if (event.key === 'ArrowRight') emit('open', props.next.id)
}

watch(
  () => props.character.id,
  () => {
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

      <div ref="body" class="body">
        <figure v-if="sheet" class="turnaround">
          <img :src="sheet" :alt="`${character.name}的三视图`" />
          <figcaption class="muted">三视图</figcaption>
        </figure>
        <aside class="aside" :class="{ 'is-plain': sheet }">
          <div v-if="!sheet" class="portrait">
            <span class="portrait-initial display-title">{{ character.name.slice(0, 1) }}</span>
            <span class="portrait-note muted">立绘待补充</span>
          </div>
          <dl class="facts">
            <div v-for="field in basics" :key="field.label" class="fact">
              <dt>{{ field.label }}</dt>
              <dd>{{ field.value }}</dd>
            </div>
          </dl>
        </aside>

        <div class="main">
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
  padding: 32px 20px;
  background: rgba(59, 42, 51, 0.38);
}

.sheet {
  display: flex;
  flex-direction: column;
  width: min(880px, 100%);
  /* Fixed height so switching characters never resizes the sheet; only the body scrolls. */
  height: min(86dvh, 820px);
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
  padding: 24px 28px 18px;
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
  grid-template-columns: 220px minmax(0, 1fr);
  align-content: start;
  gap: 32px;
  padding: 24px 28px 28px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.turnaround {
  grid-column: 1 / -1;
  margin: 0;
  padding: 12px 12px 10px;
  border-radius: var(--radius-card);
  background: #fff;
  box-shadow: inset 0 0 0 1px var(--color-frame);
}

.turnaround img {
  display: block;
  width: 100%;
  height: auto;
}

.turnaround figcaption {
  margin-top: 8px;
  font-size: 12px;
  text-align: center;
}

.aside {
  align-self: start;
  position: sticky;
  top: 0;
}

.portrait {
  aspect-ratio: 3 / 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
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
  margin: 18px 0 0;
  display: grid;
  gap: 12px;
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

.main {
  min-width: 0;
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
  color: var(--color-accent);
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
  color: var(--color-accent);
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
    height: 88dvh;
    border-radius: 16px 16px 0 0;
  }

  .head {
    padding: 18px 20px 14px;
  }

  .body {
    grid-template-columns: 1fr;
    gap: 22px;
    padding: 18px 20px 22px;
  }

  .aside {
    position: static;
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  .aside.is-plain {
    grid-template-columns: 1fr;
  }

  .portrait-initial {
    font-size: 32px;
  }

  .portrait-note {
    display: none;
  }

  .facts {
    margin: 0;
    gap: 8px;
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

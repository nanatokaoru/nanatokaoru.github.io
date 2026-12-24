<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import CharacterDialog from '@/components/CharacterDialog.vue'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { layoutRelationEdges, type LayoutEdge } from '@/data/relationLayout'
import { WORLD_ARTICLE_GROUPS, WORLD_ARTICLE_SOURCE } from '@/data/worldAnalysis'
import {
  WORLD_CHARACTERS,
  WORLD_GROUPS,
  WORLD_MAP,
  WORLD_NODES,
  WORLD_PLACES,
  WORLD_RELATIONS,
  type WorldNode,
} from '@/data/world'

useDocumentTitle('世界观')

const isDev = import.meta.env.DEV

/** 顶部分区导航：滚动时高亮当前所在区块，避免「点了但不知道自己在哪」 */
const SECTIONS = [
  { id: 'world-analysis', label: '拆解与访谈' },
  { id: 'world-map', label: '地图' },
  { id: 'world-characters', label: '角色' },
  { id: 'world-relations', label: '关系' },
] as const

const activeSection = ref('')
let spyFrame = 0

function updateActiveSection() {
  spyFrame = 0
  const probe = window.innerHeight * 0.32
  let current: string = SECTIONS[0].id
  for (const section of SECTIONS) {
    const el = document.getElementById(section.id)
    if (el && el.getBoundingClientRect().top - probe <= 0) current = section.id
  }
  activeSection.value = current
}

function onSpyScroll() {
  if (spyFrame) return
  spyFrame = requestAnimationFrame(updateActiveSection)
}

onMounted(() => {
  updateActiveSection()
  window.addEventListener('scroll', onSpyScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onSpyScroll)
  if (spyFrame) cancelAnimationFrame(spyFrame)
})

const NODE_HALF_W = 60
const NODE_HALF_H = 20

const placed = new Set(WORLD_NODES.map((node) => node.id))
const graphNodes: WorldNode[] = [
  ...WORLD_NODES,
  ...WORLD_CHARACTERS.filter((character) => !placed.has(character.id)).map((character, index) => ({
    id: character.id,
    label: character.name,
    x: 160 + (index % 5) * 180,
    y: 720 + Math.floor(index / 5) * 140,
  })),
]

const nodeById = new Map(graphNodes.map((n) => [n.id, n]))
const labelOf = (id: string) => nodeById.get(id)?.label ?? id
const characterName = (id: string) => WORLD_CHARACTERS.find((c) => c.id === id)?.name ?? labelOf(id)

const diagram = computed(() => layoutRelationEdges(graphNodes, WORLD_RELATIONS))
const edges = computed<LayoutEdge[]>(() => diagram.value.edges)

const selected = ref<string | null>(null)

function toggleNode(id: string) {
  selected.value = selected.value === id ? null : id
}

function isActive(edge: LayoutEdge) {
  return selected.value !== null && (edge.from === selected.value || edge.to === selected.value)
}

const relationLines = WORLD_RELATIONS.map((rel) => {
  const arrow = rel.mutual ? '↔' : '→'
  return `${characterName(rel.from)} ${arrow} ${characterName(rel.to)}：${rel.label}`
})

const selectedId = ref<string | null>(null)
const selectedIndex = computed(() => WORLD_CHARACTERS.findIndex((c) => c.id === selectedId.value))
const selectedCharacter = computed(() =>
  selectedIndex.value >= 0 ? WORLD_CHARACTERS[selectedIndex.value] : null,
)
const neighbor = (delta: number) => {
  const count = WORLD_CHARACTERS.length
  const index = (selectedIndex.value + delta + count) % count
  return WORLD_CHARACTERS[index]
}

let returnFocus: HTMLElement | null = null

function openCharacter(id: string) {
  if (selectedId.value === null && document.activeElement instanceof HTMLElement) {
    returnFocus = document.activeElement
  }
  selectedId.value = id
}

function closeCharacter() {
  selectedId.value = null
  const target = returnFocus
  returnFocus = null
  void nextTick(() => target?.focus())
}

const characterGroups = computed(() =>
  WORLD_GROUPS.map((group) => ({
    group,
    items: WORLD_CHARACTERS.filter((c) => c.group === group),
  })).filter((g) => g.items.length > 0),
)

const placeGroups = computed(() => {
  const order: string[] = []
  for (const place of WORLD_PLACES) {
    if (place.area && !order.includes(place.area)) order.push(place.area)
  }
  return order.map((area) => ({
    area,
    items: WORLD_PLACES.filter((place) => place.area === area),
  }))
})

function nodeClass(node: WorldNode) {
  return { 'is-selected': selected.value === node.id }
}

/** 收起状态下也让人看到这组里有什么，避免「这组是空的」错觉 */
function previewOf(group: { items: { article: { title: string } }[] }) {
  const titles = group.items.slice(0, 3).map((entry) => entry.article.title)
  return group.items.length > 3 ? `${titles.join(' · ')} …` : titles.join(' · ')
}
</script>

<template>
  <div class="page world-page">
    <nav class="top">
      <RouterLink class="back muted" :to="{ name: 'home' }">返回首页</RouterLink>
      <h1 class="display-title">世界观</h1>
      <p class="lead muted">
        草案。地图与角色整理自原作已确认的设定；上面的原著拆解与作者访谈，针对作品本身。
        <RouterLink v-if="isDev" class="edit-link" :to="{ name: 'world-edit' }">编辑设定</RouterLink>
      </p>
    </nav>

    <nav class="sections" aria-label="世界观分区">
      <a
        v-for="section in SECTIONS"
        :key="section.id"
        :href="`#${section.id}`"
        :class="{ 'is-current': activeSection === section.id }"
        :aria-current="activeSection === section.id ? 'true' : undefined"
        >{{ section.label }}</a
      >
    </nav>

    <section id="world-analysis" class="world-section">
      <h2 class="section-title display-title">原著拆解与访谈</h2>
      <p class="legend muted">
        对甘詰留太《奈奈与薰的SM日记》原作的十二篇分析，先讲作品本身，再谈改编时该保留什么；最后一组是作者访谈摘录。
      </p>
      <div class="article-groups">
        <details
          v-for="(group, groupIndex) in WORLD_ARTICLE_GROUPS"
          :key="group.label"
          class="article-group"
          :open="groupIndex === 0 || groupIndex === WORLD_ARTICLE_GROUPS.length - 1"
        >
          <summary>
            <span class="group-heading display-title">{{ group.label }}</span>
            <span class="group-count muted">{{ group.items.length }} 篇</span>
            <span class="group-preview muted">{{ previewOf(group) }}</span>
          </summary>
          <p class="group-note muted">{{ group.note }}</p>
          <div class="article-grid">
            <RouterLink
              v-for="entry in group.items"
              :key="entry.article.slug"
              class="article-card card"
              :to="{ name: 'world-article', params: { slug: entry.article.slug } }"
            >
              <span class="article-ordinal muted">{{ String(entry.ordinal).padStart(2, '0') }}</span>
              <span class="article-kicker muted">{{ entry.article.kicker }}</span>
              <span class="article-title display-title">{{ entry.article.title }}</span>
              <span class="article-summary muted">{{ entry.article.summary }}</span>
            </RouterLink>
          </div>
        </details>
      </div>
      <p class="article-source muted">
        前十二篇整理自对话记录「{{ WORLD_ARTICLE_SOURCE.title }}」，摘录于
        {{ WORLD_ARTICLE_SOURCE.capturedAt }}；采访篇摘录并翻译自 BookLive、HAREM、CCSX 等原访谈页。
      </p>
    </section>

    <section id="world-map" class="world-section">
      <h2 class="section-title display-title">地图</h2>
      <figure class="map-frame card">
        <img
          class="map-image"
          :src="WORLD_MAP"
          alt="日本地图：东京位于本州中部东侧，冲绳位于九州西南方的海上，中间一条虚线航线相连"
          width="1024"
          height="576"
          loading="lazy"
        />
        <figcaption class="muted">
          示意图只画出东京与冲绳之间的航线；学校、车站等具体地点按区域列在下方。
        </figcaption>
      </figure>
      <div class="place-groups">
        <div v-for="group in placeGroups" :key="group.area" class="place-group">
          <h3 class="place-area display-title">{{ group.area }}</h3>
          <ul class="place-list">
            <li v-for="place in group.items" :key="place.name">
              <span class="place-name">{{ place.name }}</span>
              <span class="place-note muted">{{ place.note }}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section id="world-characters" class="world-section">
      <h2 class="section-title display-title">角色</h2>

      <Transition name="dialog">
        <CharacterDialog
          v-if="selectedCharacter"
          :character="selectedCharacter"
          :prev="neighbor(-1)"
          :next="neighbor(1)"
          :index="selectedIndex"
          :total="WORLD_CHARACTERS.length"
          :name-of="characterName"
          @close="closeCharacter"
          @open="openCharacter"
        />
      </Transition>

      <div v-for="group in characterGroups" :key="group.group" class="character-group">
        <h3 class="group-title muted">{{ group.group }}</h3>
        <div class="character-grid">
          <button
            v-for="c in group.items"
            :key="c.id"
            type="button"
            class="character card"
            :class="{ 'is-selected': selectedId === c.id, 'is-placeholder': !c.portrait }"
            :aria-pressed="selectedId === c.id"
            @click="openCharacter(c.id)"
          >
            <div v-if="c.portrait" class="portrait">
              <img :src="c.portrait" :alt="c.name" />
            </div>
            <div v-else class="portrait is-blank">
              <span class="portrait-initial display-title" aria-hidden="true">{{ c.name.slice(0, 1) }}</span>
              <span class="portrait-note muted">档案未填</span>
            </div>
            <div class="character-text">
              <span class="character-name display-title">{{ c.name }}</span>
              <p class="character-line muted">{{ c.line }}</p>
            </div>
          </button>
        </div>
      </div>
    </section>

    <section id="world-relations" class="world-section">
      <h2 class="section-title display-title">关系</h2>
      <p class="legend muted">
        箭头从 A 指向 B，文字是 B 是 A 的什么；双向箭头表示相互关系。点选一个人，只高亮与他相关的线。
      </p>
      <div class="diagram-scroll">
        <svg
          class="relation-diagram"
          :class="{ 'is-focused': selected !== null }"
          :viewBox="diagram.viewBox"
          role="img"
          aria-label="人物关系有向图"
        >
          <defs>
            <marker
              id="world-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path class="arrow-head" d="M0 0 L10 5 L0 10 z" />
            </marker>
          </defs>

          <g class="edges">
            <g
              v-for="edge in edges"
              :key="edge.key"
              class="edge"
              :class="{ 'is-active': isActive(edge) }"
            >
              <path
                :d="edge.d"
                fill="none"
                marker-end="url(#world-arrow)"
                :marker-start="edge.mutual ? 'url(#world-arrow)' : undefined"
              />
            </g>
          </g>

          <g class="nodes">
            <g
              v-for="node in graphNodes"
              :key="node.id"
              class="node"
              :class="nodeClass(node)"
              :transform="`translate(${node.x} ${node.y})`"
              role="button"
              tabindex="0"
              :aria-pressed="selected === node.id"
              @click="toggleNode(node.id)"
              @keydown.enter.prevent="toggleNode(node.id)"
              @keydown.space.prevent="toggleNode(node.id)"
            >
              <rect :x="-NODE_HALF_W" :y="-NODE_HALF_H" width="120" height="40" rx="8" />
              <text text-anchor="middle" dominant-baseline="central">{{ characterName(node.id) }}</text>
            </g>
          </g>

          <g class="labels">
            <text
              v-for="edge in edges"
              :key="edge.key"
              class="edge-label"
              :class="{ 'is-active': isActive(edge) }"
              :x="edge.lx"
              :y="edge.ly"
              text-anchor="middle"
              dominant-baseline="middle"
            >
              {{ edge.label }}
            </text>
          </g>
        </svg>
      </div>
      <p class="diagram-hint muted">图可以左右滑动，点一个人看他的关系</p>

      <h3 class="list-title muted">关系列表</h3>
      <ul class="relation-list">
        <li v-for="line in relationLines" :key="line">{{ line }}</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.top {
  margin-bottom: 40px;
}

.back {
  display: inline-block;
  font-size: 14px;
  margin-bottom: 14px;
}

.top h1 {
  font-size: clamp(28px, 4vw, 40px);
  margin-bottom: 10px;
}

.lead {
  margin-bottom: 18px;
  font-size: 14px;
}

.edit-link {
  margin-left: 10px;
  color: var(--color-accent-ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.sections {
  position: sticky;
  top: 0;
  z-index: 15;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 0 12px;
  margin-bottom: 12px;
  background: var(--color-bar);
  backdrop-filter: blur(6px);
}

.sections a {
  padding: 6px 14px;
  border-radius: 999px;
  background: var(--color-frame);
  color: var(--color-muted);
  font-size: 13px;
  transition: color var(--motion-duration) ease, background var(--motion-duration) ease;
}

.sections a:hover {
  color: var(--color-accent-ink);
  background: rgba(176, 61, 110, 0.08);
}

.sections a.is-current {
  color: var(--color-accent-ink);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.32), var(--shadow-card);
}

.world-section {
  margin-bottom: 56px;
  scroll-margin-top: 72px;
}

.section-title {
  font-size: 22px;
  margin-bottom: 16px;
}

/* Analysis */
.article-groups {
  display: grid;
  gap: 18px;
}

.article-group {
  border-top: 1px solid var(--color-frame);
  padding-top: 14px;
}

.article-group summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
  padding: 2px 0 8px;
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.article-group summary::-webkit-details-marker {
  display: none;
}

.article-group summary::before {
  content: '▸';
  flex: none;
  color: var(--color-accent-ink);
  font-size: 12px;
  transition: transform var(--motion-duration) var(--motion-ease);
}

.article-group[open] summary::before {
  transform: rotate(90deg);
}

.article-group summary:hover .group-heading {
  color: var(--color-accent-ink);
}

.group-heading {
  font-size: 18px;
  line-height: 1.4;
}

.group-count {
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.group-note {
  font-size: 13px;
  margin: 0 0 14px 22px;
}

.group-preview {
  display: none;
  flex: 1 0 100%;
  margin: 2px 0 0 22px;
  font-size: 12.5px;
  line-height: 1.6;
}

.article-group:not([open]) .group-preview {
  display: block;
}

.article-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}

.article-card {
  display: grid;
  gap: 6px;
  padding: 18px 20px 20px;
  align-content: start;
  transition:
    transform var(--motion-duration) var(--motion-ease),
    box-shadow var(--motion-duration) ease;
}

.article-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 28px rgba(59, 42, 51, 0.12);
}

.article-ordinal {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.08em;
}

.article-kicker {
  font-size: 13px;
  letter-spacing: 0.02em;
}

.article-title {
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.5;
  margin-top: 2px;
  text-wrap: pretty;
  transition: color var(--motion-duration) ease;
}

.article-card:hover .article-title {
  color: var(--color-accent-ink);
}

.article-summary {
  font-size: 13px;
  line-height: 1.7;
}

.article-source {
  margin-top: 14px;
  font-size: 12.5px;
}

/* Map */
.map-frame {
  margin: 0 0 24px;
  padding: 16px;
}

.map-image {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 8px;
  background: var(--color-frame);
}

.map-frame figcaption {
  margin-top: 10px;
  font-size: 13px;
}

.place-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 24px;
}

.place-area {
  font-size: 18px;
  margin-bottom: 8px;
}

.place-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.place-list li {
  display: flex;
  flex-direction: column;
  padding: 10px 0;
  border-bottom: 1px solid var(--color-frame);
}

.place-name {
  font-size: 15px;
}

.place-note {
  font-size: 13px;
}

/* Characters */
.character-group + .character-group {
  margin-top: 28px;
}

.group-title {
  font-size: 13px;
  margin-bottom: 12px;
  letter-spacing: 0.04em;
}

.character-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 18px;
}

.character {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  height: 100%;
  overflow: hidden;
  width: 100%;
  padding: 0;
  border: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    transform var(--motion-duration) var(--motion-ease),
    box-shadow var(--motion-duration) ease;
}

.character.is-selected {
  box-shadow:
    0 0 0 2px var(--color-accent),
    0 10px 24px rgba(176, 61, 110, 0.18);
}

.character:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 28px rgba(59, 42, 51, 0.12);
}

.portrait {
  position: relative;
  flex: none;
  width: 100%;
  aspect-ratio: 3 / 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  overflow: hidden;
  background: transparent;
}

/* 立绘不再贴到卡片边缘：左右与页头留 12px 内缩，底部与文字块自然相接 */
.portrait img {
  position: absolute;
  top: 12px;
  left: 12px;
  width: calc(100% - 24px);
  height: calc(100% - 12px);
  border-radius: 10px;
  object-fit: cover;
}

.portrait-initial {
  font-size: 40px;
  color: var(--color-muted);
  opacity: 0.6;
}

.portrait-note {
  font-size: 12px;
}

/* 没有立绘的角色：留同尺寸的空位，用虚线框标成「档案未填」，保证整排卡片齐平 */
.portrait.is-blank {
  background: transparent;
}

.portrait.is-blank::before {
  content: '';
  position: absolute;
  top: 12px;
  right: 12px;
  bottom: 0;
  left: 12px;
  border: 1px dashed rgba(176, 61, 110, 0.26);
  border-radius: 10px;
  background: rgba(246, 238, 241, 0.45);
}

.portrait.is-blank > * {
  position: relative;
}

.character-text {
  flex: 1;
  padding: 10px 12px 14px;
}

.character-name {
  font-size: 16px;
  margin-bottom: 4px;
}

.character-line {
  min-height: 3em;
  font-size: 13px;
  line-height: 1.5;
}

/* Relations */
.legend {
  font-size: 13px;
  margin-bottom: 14px;
}

.diagram-scroll {
  overflow-x: auto;
  background: var(--color-surface);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-card);
  padding: 12px;
}

.relation-diagram {
  display: block;
  width: 100%;
  min-width: 720px;
  height: auto;
}

/* 窄屏：关系图比容器宽，给一句滑动提示 + 右侧渐隐暗示可以横向拖动 */
.diagram-hint {
  display: none;
  margin-top: 10px;
  font-size: 12.5px;
}

.arrow-head {
  fill: var(--color-muted);
}

.edge path {
  stroke: var(--color-muted);
  stroke-width: 1.4;
  fill: none;
  transition: stroke var(--motion-duration) ease;
}

.edge-label {
  fill: var(--color-muted);
  font-size: 13px;
  font-family: var(--font-body);
  paint-order: stroke;
  stroke: var(--color-surface);
  stroke-width: 5px;
  stroke-linejoin: round;
}

.edge.is-active path {
  stroke: var(--color-accent);
  stroke-width: 2;
}

.edge-label.is-active {
  fill: var(--color-accent);
}

.edge.is-active .arrow-head {
  fill: var(--color-accent);
}

/* 点选某人后，无关的线与节点退到背景，让相关关系一眼看出来 */
.edge path,
.edge-label,
.node rect,
.node text {
  transition: opacity var(--motion-duration) ease, stroke var(--motion-duration) ease;
}

.relation-diagram.is-focused .edge:not(.is-active) path {
  opacity: 0.16;
}

.relation-diagram.is-focused .edge-label:not(.is-active) {
  opacity: 0.18;
}

.relation-diagram.is-focused .node:not(.is-selected) rect {
  stroke-opacity: 0.12;
}

.relation-diagram.is-focused .node:not(.is-selected) text {
  opacity: 0.45;
}

.node {
  cursor: pointer;
  outline: none;
}

.node rect {
  fill: var(--color-surface);
  stroke: var(--color-muted);
  stroke-width: 1;
  stroke-opacity: 0.45;
  transition: stroke var(--motion-duration) ease, stroke-opacity var(--motion-duration) ease;
}

.node text {
  fill: var(--color-text);
  font-size: 14px;
  font-family: var(--font-body);
  pointer-events: none;
}

.node:hover rect,
.node.is-selected rect {
  stroke: var(--color-accent);
  stroke-opacity: 1;
}

.node:focus-visible rect {
  stroke: var(--color-accent);
  stroke-opacity: 1;
  stroke-width: 2;
}

.list-title {
  margin: 28px 0 10px;
  font-size: 13px;
}

.relation-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 6px;
  font-size: 14px;
}

@media (max-width: 800px) {
  .place-groups {
    grid-template-columns: 1fr;
  }

  .article-grid {
    grid-template-columns: 1fr;
  }

  /* 角色卡改两列，并压缩内边距，避免一列排下来拉出两万像素的长页 */
  .character-grid {
    grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
    gap: 12px;
  }

  .character-text {
    padding: 8px 10px 12px;
  }

  .character-name {
    font-size: 15px;
  }

  .character-line {
    min-height: 0;
    font-size: 12.5px;
  }

  .portrait-initial {
    font-size: 28px;
  }

  .portrait-note {
    font-size: 11.5px;
  }

  .portrait img {
    top: 8px;
    left: 8px;
    width: calc(100% - 16px);
    height: calc(100% - 8px);
    border-radius: 8px;
  }

  .portrait.is-blank::before {
    top: 8px;
    right: 8px;
    left: 8px;
  }

  .diagram-hint {
    display: block;
  }

  /* 右缘渐隐，暗示图还能往右拖 */
  .diagram-scroll {
    position: relative;
  }

  .diagram-scroll::after {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 26px;
    border-radius: 0 var(--radius-card) var(--radius-card) 0;
    background: linear-gradient(to right, rgba(255, 255, 255, 0), var(--color-surface));
    pointer-events: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .character:hover {
    transform: none;
  }

  .article-card:hover {
    transform: none;
  }
}
</style>

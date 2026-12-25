<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BackLink from '@/components/BackLink.vue'
import BackToTop from '@/components/BackToTop.vue'
import ChapterCard from '@/components/ChapterCard.vue'
import MissingNotice from '@/components/MissingNotice.vue'
import VolumeIntro from '@/components/VolumeIntro.vue'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { useReadMarks } from '@/composables/useReadMarks'
import { useReadingProgress } from '@/composables/useReadingProgress'
import { useNovelProgress } from '@/composables/useNovelProgress'
import { getPartMeta, isPartId, listChapterGroups } from '@/data/catalog'
import { thumb, galleryThumb } from '@/data/thumb'
import { mainVolumeBlurb } from '@/data/mainVolumes'
import { hasNovel } from '@/data/novel'
import { seriesBiblio, volumeBiblio, volumeSummary } from '@/data/volumeBiblio'

const route = useRoute()
const router = useRouter()

const partParam = computed(() => String(route.params.part ?? ''))

const meta = computed(() => (isPartId(partParam.value) ? getPartMeta(partParam.value) : null))
useDocumentTitle(computed(() => meta.value?.label ?? null))
const { forPart } = useReadingProgress()
const resume = computed(() => (meta.value ? forPart(meta.value.id) : null))
const novelSpots = useNovelProgress()
const marks = useReadMarks()
/** 整篇的已读话号集合，卡片徽标和卷标题计数都读它 */
const readSet = computed(() => (meta.value ? marks.readSet(meta.value.id) : new Set<number>()))
function volumeReadCount(group: { chapters: { num: number }[] }): number {
  const set = readSet.value
  return group.chapters.reduce((n, chapter) => n + (set.has(chapter.num) ? 1 : 0), 0)
}
const novelResume = computed(() => (meta.value ? novelSpots.forPart(meta.value.id) : null))
const resumeNum = computed(() => {
  const n = Number(resume.value?.id)
  return Number.isInteger(n) ? n : null
})

/**
 * 本篇章的续读条：漫画和文稿各存各的进度，谁更近谁排前面当主按钮，
 * 另一条降级成描边按钮。都没有就整条不出现。
 */
const resumeEntries = computed(() => {
  const list: {
    kind: 'manga' | 'novel'
    at: number
    to: Record<string, unknown>
    text: string
  }[] = []
  const manga = resume.value
  if (manga && meta.value) {
    list.push({
      kind: 'manga',
      at: manga.at,
      to: {
        name: 'read',
        query: { part: meta.value.id, source: 'chapter', id: manga.id, page: String(manga.page) },
      },
      text: `${spacedNum(manga.title)} · 第 ${manga.page} 页`,
    })
  }
  const novel = novelResume.value
  if (novel && meta.value) {
    list.push({
      kind: 'novel',
      at: novel.at,
      to: { name: 'novel', params: { part: meta.value.id, id: String(novel.num) } },
      text: `第 ${novel.num} 话 ${novel.title}`,
    })
  }
  return list.sort((a, b) => b.at - a.at)
})
const chapterGroups = computed(() =>
  isPartId(partParam.value) ? listChapterGroups(partParam.value) : [],
)
/** 整篇读了多少话，给标题下那条进度用；卷里的小计数在 volumeReadCount 里 */
const readCount = computed(() => (meta.value ? marks.readCount(meta.value.id) : 0))
const totalChapters = computed(() =>
  chapterGroups.value.reduce((n, group) => n + group.chapters.length, 0),
)
const readPercent = computed(() =>
  totalChapters.value ? Math.round((readCount.value / totalChapters.value) * 100) : 0,
)
/** 第一篇还没读完的话；按话号升序找，跳过的最前面就是下次该读的 */
const firstUnread = computed(() => {
  if (!meta.value) return null
  const set = readSet.value
  for (const group of chapterGroups.value) {
    for (const chapter of group.chapters) {
      if (Number.isInteger(chapter.num) && !set.has(chapter.num)) return chapter.num
    }
  }
  return null
})

function gotoFirstUnread() {
  if (!meta.value || firstUnread.value == null) return
  void router.push({
    name: 'read',
    query: { part: meta.value.id, source: 'chapter', id: String(firstUnread.value) },
  })
}
const jumpInput = ref('')
const jumpError = ref('')

// 每卷封面的图只在 catalog-meta.json 里拿，不再为一个卷头去下载整套封面图册
const coverByVolume = computed(() => {
  const covers = new Map<number, string>()
  if (!meta.value) return covers
  for (const [num, url] of Object.entries(meta.value.volumeCovers)) {
    covers.set(Number(num), thumb(url))
  }
  return covers
})

// Settled image counts per "part:kind", so each special card knows when its previews are in.
const settledPreviews = reactive<Record<string, number>>({})

function previewKey(kind: string) {
  return `${meta.value?.id ?? ''}:${kind}`
}

function settlePreview(kind: string) {
  const key = previewKey(kind)
  settledPreviews[key] = (settledPreviews[key] ?? 0) + 1
}

function previewReady(item: { kind: string; rightImageUrl?: string }) {
  const needed = item.kind === 'dual' && item.rightImageUrl ? 2 : 1
  return (settledPreviews[previewKey(item.kind)] ?? 0) >= needed
}

function volumeNumber(label: string) {
  const matched = label.match(/\d+/)
  if (!matched) return null
  const n = Number(matched[0])
  return Number.isInteger(n) ? n : null
}

function volumeBlurb(label: string) {
  const n = volumeNumber(label)
  if (n == null || !meta.value) return undefined
  // 本篇沿用站内已有的单行本简介，夏日篇与高校篇用整理稿的逐卷简介
  if (meta.value.id === 'main') return mainVolumeBlurb(n)
  return volumeSummary(meta.value.id, n)?.paragraphs
}

function volumeSubtitle(label: string) {
  const n = volumeNumber(label)
  if (n == null || !meta.value || meta.value.id === 'main') return undefined
  return volumeSummary(meta.value.id, n)?.title
}

const series = computed(() => (meta.value ? seriesBiblio(meta.value.id) : null))

function volumeBiblioLine(label: string) {
  const n = volumeNumber(label)
  if (n == null || !meta.value) return undefined
  const info = volumeBiblio(meta.value.id, n)
  if (!info) return undefined
  return `发行 ${info.release}　ISBN ${info.isbn}`
}

function chapterExists(num: number) {
  return chapterGroups.value.some((group) => group.chapters.some((chapter) => chapter.num === num))
}

/** 漫画清单里的标题写作「第12话」，文稿那边是「第 9 话」，续读条上统一成一种排法 */
function spacedNum(title: string) {
  return title.replace(/第(\d+)话/g, '第 $1 话')
}

function jumpToChapter() {
  if (!meta.value) return
  const num = Number(jumpInput.value)
  if (!Number.isInteger(num) || num < 1) {
    jumpError.value = '请输入话数'
    return
  }
  if (!chapterExists(num)) {
    jumpError.value = `没有第${num}话`
    return
  }
  jumpError.value = ''
  void router.push({
    name: 'read',
    query: { part: meta.value.id, source: 'chapter', id: String(num) },
  })
}

// The volume the reader is in, shown on the sticky jump bar.
const activeVolume = ref<number | null>(null)

// Runs on every scroll event, not behind requestAnimationFrame: a frame can be
// deferred in background or unfocused tabs, which left the last volume stale.
function updateActiveVolume() {
  const blocks = Array.from(document.querySelectorAll<HTMLElement>('.volume-block[id^="vol-"]'))
  const first = blocks[0]
  if (!first) {
    activeVolume.value = null
    return
  }
  // A jump lands the heading ~140px from the top (scroll-margin), a bit below the bar,
  // so count a volume as current once its heading is within reach of the bar.
  const bar = document.querySelector<HTMLElement>('.chapter-tools')
  const line = (bar?.getBoundingClientRect().bottom ?? 0) + 90
  let current = Number(first.id.slice(4))
  for (const block of blocks) {
    if (block.getBoundingClientRect().top > line) break
    current = Number(block.id.slice(4))
  }
  activeVolume.value = current
}

function jumpVolume(label: string) {
  const n = volumeNumber(label)
  // Highlight right away; scroll events can lag right after an anchor jump.
  if (n !== null) activeVolume.value = n
  window.setTimeout(updateActiveVolume, 300)
}

function isActiveVolume(label: string) {
  const n = volumeNumber(label)
  return n !== null && n === activeVolume.value
}

watch(activeVolume, () => {
  void nextTick(() => {
    const nav = document.querySelector<HTMLElement>('.volume-jump')
    const link = nav?.querySelector<HTMLElement>('a[aria-current="true"]')
    if (!nav || !link) return
    const navBox = nav.getBoundingClientRect()
    const linkBox = link.getBoundingClientRect()
    nav.scrollBy({
      left: linkBox.left - navBox.left - (navBox.width - linkBox.width) / 2,
      behavior: 'smooth',
    })
  })
})

watch(
  () => meta.value?.id,
  () => {
    void nextTick(updateActiveVolume)
  },
)

onMounted(() => {
  window.addEventListener('scroll', updateActiveVolume, { passive: true })
  updateActiveVolume()
})

onUnmounted(() => {
  window.removeEventListener('scroll', updateActiveVolume)
})

const galleries = computed(() => {
  if (!meta.value) return []
  const { firsts, counts } = meta.value
  return [
    {
      kind: 'covers' as const,
      label: '封面图',
      count: counts.covers,
      leftImageUrl: galleryThumb(firsts.covers),
    },
    {
      kind: 'pictures' as const,
      label: '彩图',
      count: counts.pictures,
      leftImageUrl: galleryThumb(firsts.pictures),
    },
    {
      kind: 'dual' as const,
      label: '双页图',
      count: counts.dual,
      leftImageUrl: galleryThumb(firsts.dual.left),
      rightImageUrl: galleryThumb(firsts.dual.right),
    },
  ]
})
</script>

<template>
  <div>
  <MissingNotice v-if="!meta" />
  <div v-else class="page part-page">
    <nav class="top">
      <BackLink :to="{ name: 'home' }" label="返回专题" />
      <h1 class="display-title">{{ meta.label }}</h1>
      <div v-if="resumeEntries.length" class="resume-row">
        <RouterLink
          v-for="(entry, i) in resumeEntries"
          :key="entry.kind"
          class="resume-btn"
          :class="{ primary: i === 0 }"
          :to="entry.to"
        >
          <span class="resume-kind">{{ entry.kind === 'manga' ? '漫画' : '文稿' }}</span>
          <span class="resume-text">{{ entry.text }}</span>
          <span class="resume-arrow" aria-hidden="true">→</span>
        </RouterLink>
      </div>

      <p v-if="readCount" class="part-progress">
        <span class="part-progress-text">已读 {{ readCount }}/{{ totalChapters }} 话</span>
        <span class="part-progress-track" aria-hidden="true">
          <span class="part-progress-fill" :style="{ width: `${readPercent}%` }" />
        </span>
        <span class="part-progress-pct">{{ readPercent }}%</span>
        <button
          v-if="firstUnread != null"
          class="part-progress-jump"
          type="button"
          @click="gotoFirstUnread"
        >
          跳到第 {{ firstUnread }} 话
        </button>
      </p>
    </nav>

    <section class="special">
      <h2 class="section-title">特别展示</h2>
      <div class="special-grid">
        <RouterLink
          v-for="item in galleries"
          :key="item.kind"
          class="special-card"
          :to="{ name: 'gallery', params: { part: meta.id, kind: item.kind } }"
        >
          <div
            class="preview skeleton"
            :class="{ dual: item.kind === 'dual', 'is-ready': previewReady(item) }"
          >
            <template v-if="item.kind === 'dual' && item.rightImageUrl">
              <img
                :src="item.leftImageUrl"
                alt=""
                loading="lazy"
                @load="settlePreview(item.kind)"
                @error="settlePreview(item.kind)"
              />
              <img
                :src="item.rightImageUrl"
                alt=""
                loading="lazy"
                @load="settlePreview(item.kind)"
                @error="settlePreview(item.kind)"
              />
            </template>
            <img
              v-else
              :src="item.leftImageUrl"
              :alt="item.label"
              loading="lazy"
              @load="settlePreview(item.kind)"
              @error="settlePreview(item.kind)"
            />
            <div class="overlay">
              <span class="label">{{ item.label }}</span>
              <span class="count">{{ item.count }}</span>
            </div>
          </div>
        </RouterLink>
      </div>
    </section>

    <section v-if="series" class="biblio">
      <h2 class="section-title">书目</h2>
      <dl class="biblio-grid">
        <div>
          <dt>系列</dt>
          <dd>{{ series.title }}</dd>
        </div>
        <div>
          <dt>作者</dt>
          <dd>{{ series.author }}</dd>
        </div>
        <div>
          <dt>出版社</dt>
          <dd>{{ series.publisher }}</dd>
        </div>
        <div>
          <dt>书系</dt>
          <dd>{{ series.imprint }}</dd>
        </div>
        <div>
          <dt>卷数</dt>
          <dd>{{ series.volumes.length }} 卷</dd>
        </div>
      </dl>
      <p class="biblio-positioning">{{ series.positioning }}</p>
      <p class="biblio-note muted">{{ series.note }}</p>
    </section>

    <section class="chapters">
      <h2 class="section-title">章节（{{ meta.counts.chapters }} 话）</h2>
      <div class="chapter-tools">
        <nav v-if="meta.id === 'main'" class="volume-jump" aria-label="按卷跳转">
          <a
            v-for="group in chapterGroups"
            :key="group.volume"
            :href="`#vol-${volumeNumber(group.volume)}`"
            :aria-current="isActiveVolume(group.volume) ? 'true' : undefined"
            @click="jumpVolume(group.volume)"
          >
            {{ volumeNumber(group.volume) }}
          </a>
        </nav>
        <form class="chapter-jump-form" @submit.prevent="jumpToChapter">
          <label class="jump-label" for="chapter-jump-input">跳到第</label>
          <input
            id="chapter-jump-input"
            v-model="jumpInput"
            class="jump-input"
            type="number"
            inputmode="numeric"
            min="1"
            step="1"
            name="chapter"
            autocomplete="off"
            placeholder="话数"
          />
          <button type="submit" class="jump-go">话</button>
          <span v-if="jumpError" class="jump-error" role="status">{{ jumpError }}</span>
        </form>
      </div>
      <div
        v-for="group in chapterGroups"
        :id="volumeNumber(group.volume) != null ? `vol-${volumeNumber(group.volume)}` : undefined"
        :key="group.volume"
        class="volume-block"
      >
        <VolumeIntro
          v-if="volumeBlurb(group.volume)"
          :title="group.volume"
          :cover-url="coverByVolume.get(volumeNumber(group.volume) ?? 0)"
          :paragraphs="volumeBlurb(group.volume) ?? []"
          :biblio="volumeBiblioLine(group.volume)"
          :subtitle="volumeSubtitle(group.volume)"
        />
        <h3 v-else class="volume-title">{{ group.volume }}</h3>
        <p v-if="volumeReadCount(group)" class="volume-read muted">
          已读 {{ volumeReadCount(group) }}/{{ group.chapters.length }}
        </p>
        <div class="chapter-grid">
          <div
            v-for="chapter in group.chapters"
            :id="`chapter-${meta.id}-${chapter.num}`"
            :key="`${meta.id}-${chapter.num}`"
            class="chapter-anchor"
          >
            <ChapterCard
              :num="chapter.num"
              :chapter-name="chapter.chapterName"
              :left-image-url="chapter.leftImageUrl"
              :current="resumeNum === chapter.num"
              :novel="hasNovel(meta.id, chapter.num)"
              :read="readSet.has(chapter.num)"
              :to="{
                name: 'read',
                query: { part: meta.id, source: 'chapter', id: String(chapter.num) },
              }"
            />
          </div>
        </div>
      </div>
    </section>
    <BackToTop />
  </div>
  </div>
</template>

<style scoped>
.top {
  margin-bottom: 24px;
}

.back-link {
  margin-bottom: 8px;
}

h1 {
  font-size: 28px;
  text-wrap: balance;
}

/* 续读条：主按钮实心 accent，次按钮描边，和首页同一套按钮语言 */
.resume-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}

.resume-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  min-height: var(--ctl-h);
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-hairline);
  color: var(--color-text);
  font-size: 13.5px;
  line-height: 1.4;
  transition:
    background var(--motion-duration) ease,
    box-shadow var(--motion-duration) ease,
    color var(--motion-duration) ease,
    transform var(--motion-duration) var(--motion-ease);
}

.resume-btn:hover {
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.35);
  color: var(--color-accent-ink);
  transform: translateY(-1px);
}

.resume-btn:active {
  transform: translateY(1px);
}

.resume-btn.primary {
  background: var(--color-accent);
  box-shadow: var(--shadow-btn);
  color: #fff;
}

.resume-btn.primary:hover {
  background: #9c2f5c;
  box-shadow: var(--shadow-btn-hover);
  color: #fff;
}

.resume-kind {
  flex: 0 0 auto;
  font-size: 11.5px;
  letter-spacing: 0.08em;
  opacity: 0.72;
}

.resume-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resume-arrow {
  flex: 0 0 auto;
  opacity: 0.72;
}

/* 整篇进度：只有读过才出现，别让没开始的人一进页面就看到 0% */
.part-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 12px 0 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.part-progress-track {
  position: relative;
  flex: 1 1 auto;
  max-width: 220px;
  height: 3px;
  border-radius: 999px;
  background: var(--color-hairline);
  overflow: hidden;
}

.part-progress-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: inherit;
  background: var(--color-accent-ink);
}

.part-progress-pct {
  flex: 0 0 auto;
  letter-spacing: 0.02em;
}

.part-progress-jump {
  flex: 0 0 auto;
  margin-left: 4px;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-accent-ink);
  font-family: inherit;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-thickness: 1px;
  cursor: pointer;
}

.part-progress-jump:hover {
  color: var(--color-text);
}

.section-title {
  font-size: 18px;
  margin: 8px 0 14px;
}

.special {
  margin-bottom: 36px;
}

.special-grid {
  display: grid;
  grid-template-columns: 1fr 1fr 2fr;
  gap: 14px;
  align-items: start;
}

.special-card {
  display: block;
  border-radius: var(--radius-lg);
  overflow: hidden;
  box-shadow: var(--shadow-card);
  transition:
    transform var(--motion-duration) var(--motion-ease),
    box-shadow var(--motion-duration) ease;
}

.special-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 14px 28px rgba(59, 42, 51, 0.12);
}

.preview {
  position: relative;
  aspect-ratio: 7 / 10;
  background: #1a1518;
  --skeleton-highlight: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}

.preview img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.preview.dual {
  display: flex;
  aspect-ratio: 2266 / 1600;
}

.preview.dual img {
  width: 50%;
  height: 100%;
  object-fit: cover;
  flex: 1 1 50%;
}

.overlay {
  position: absolute;
  inset: auto 0 0 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 28px 16px 14px;
  background: linear-gradient(transparent, rgba(26, 21, 24, 0.88));
  color: #fff7f9;
}

.label {
  font-size: 15px;
}

.count {
  font-family: var(--font-display);
  font-size: 28px;
  font-variant-numeric: tabular-nums;
  color: #ffc2d8;
}

.chapter-tools {
  position: sticky;
  top: env(safe-area-inset-top, 0px);
  z-index: 6;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  align-items: center;
  margin: 0 calc(-1 * (20px + env(safe-area-inset-right, 0px))) 22px
    calc(-1 * (20px + env(safe-area-inset-left, 0px)));
  padding: 8px calc(20px + env(safe-area-inset-right, 0px)) 10px
    calc(20px + env(safe-area-inset-left, 0px));
  background: var(--color-bg);
  box-shadow: 0 1px 0 rgba(59, 42, 51, 0.06);
}

.volume-jump {
  display: flex;
  flex: 1 1 220px;
  flex-wrap: nowrap;
  gap: 8px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.volume-jump::-webkit-scrollbar {
  display: none;
}

.chapter-jump-form {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.jump-label {
  font-size: 14px;
  color: var(--color-muted);
}

.jump-input {
  width: 4.5em;
  min-height: var(--ctl-h);
  padding: 0 10px;
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-variant-numeric: tabular-nums;
}

.jump-input:focus {
  border-color: var(--color-accent-ink);
  outline: none;
  box-shadow: 0 0 0 3px rgba(176, 61, 110, 0.16);
}

.jump-go {
  min-height: var(--ctl-h);
  min-width: 44px;
  padding: 0 14px;
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
  font: inherit;
  transition:
    background var(--motion-duration) ease,
    border-color var(--motion-duration) ease,
    color var(--motion-duration) ease,
    transform var(--motion-duration) var(--motion-ease);
}

.jump-go:hover {
  background: rgba(176, 61, 110, 0.08);
  border-color: rgba(176, 61, 110, 0.35);
  color: var(--color-accent-ink);
  transform: translateY(-1px);
}

.jump-go:active {
  transform: translateY(1px);
}

.jump-error {
  font-size: 13px;
  color: var(--color-accent-ink);
}

.chapter-anchor {
  scroll-margin-top: 24px;
  min-width: 0;
  /* 作为网格项拉满行高，卡片再撑满它：名字两行的行与一行的行，底边都齐 */
  display: flex;
}

.volume-jump a {
  min-width: 44px;
  min-height: var(--ctl-h);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-hairline);
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
  flex: 0 0 auto;
  background: var(--color-surface);
  transition:
    background var(--motion-duration) ease,
    border-color var(--motion-duration) ease,
    color var(--motion-duration) ease;
}

.volume-jump a:hover {
  background: rgba(176, 61, 110, 0.08);
  border-color: rgba(176, 61, 110, 0.28);
  color: var(--color-accent-ink);
}

/* Current volume: same quiet accent as the "在读" badge, not a solid fill. */
.volume-jump a[aria-current='true'] {
  background: rgba(176, 61, 110, 0.08);
  border-color: var(--color-accent-ink);
  color: var(--color-accent-ink);
  font-weight: 600;
}

.volume-block {
  scroll-margin-top: 140px;
}

.volume-block + .volume-block {
  margin-top: 28px;
}

.volume-title {
  font-family: var(--font-display);
  font-size: 16px;
  margin: 0 0 12px;
  color: var(--color-muted);
}

.volume-read {
  margin: -6px 0 12px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

.chapter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 14px;
}

/* 章节前的书目卡片：沿用站内 surface + frame 的配色，不另立一套样式 */
.biblio {
  margin-bottom: 28px;
  padding: 18px 20px 16px;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.biblio .section-title {
  margin-top: 0;
}

.biblio-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 10px 18px;
  margin: 0 0 12px;
}

.biblio-grid dt {
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--color-muted);
}

.biblio-grid dd {
  margin: 2px 0 0;
  font-size: 14px;
  color: var(--color-text);
}

.biblio-positioning {
  margin: 0 0 6px;
  font-size: 14px;
  line-height: 1.75;
}

.biblio-note {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.7;
}

@media (max-width: 700px) {
  .special-grid {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .special-card:hover {
    transform: none;
  }
}
</style>


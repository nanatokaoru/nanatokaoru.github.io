<script setup lang="ts">
import { computed, ref } from 'vue'
import { listParts } from '@/data/catalog'
import { loadNovelPart, novelTotalChars, partHasNovel, type NovelChapter } from '@/data/novel'
import { mainVolumeBlurb } from '@/data/mainVolumes'
import { seriesBiblio, volumeBiblio, volumeSummary } from '@/data/volumeBiblio'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import type { PartId } from '@/types/comic'

useDocumentTitle('小说文稿')

interface VolumeEntry {
  volume: number
  title: string
  note: string
  release: string
  items: NovelChapter[]
}

/** 卷内简介：夏日篇／高校篇取作品资料里的整段，本篇取站内单行本简介 */
function volumeNote(part: PartId, volume: number): string {
  const summary = volumeSummary(part, volume)
  if (summary?.paragraphs.length) return summary.paragraphs[0]
  const blurb = mainVolumeBlurb(volume)
  return blurb?.[0] ?? ''
}

function buildVolumes(part: PartId, chapters: readonly NovelChapter[]): VolumeEntry[] {
  const groups: VolumeEntry[] = []
  for (const chapter of chapters) {
    const last = groups[groups.length - 1]
    if (last && last.volume === chapter.volume) {
      last.items.push(chapter)
      continue
    }
    groups.push({
      volume: chapter.volume,
      title: volumeSummary(part, chapter.volume)?.title ?? '',
      note: volumeNote(part, chapter.volume),
      release: volumeBiblio(part, chapter.volume)?.release ?? '',
      items: [chapter],
    })
  }
  return groups
}

/** 索引页要看全部卷，所以三篇一起拉；拉到一篇就先渲染一篇 */
const loaded = ref<Partial<Record<PartId, readonly NovelChapter[]>>>({})
const loading = ref(true)

const wanted = listParts()
  .filter((meta) => partHasNovel(meta.id))
  .map((meta) => meta.id)

Promise.all(
  wanted.map(async (id) => {
    const chapters = await loadNovelPart(id)
    loaded.value = { ...loaded.value, [id]: chapters }
  }),
).finally(() => {
  loading.value = false
})

const parts = computed(() =>
  listParts()
    .map((meta) => {
      const chapters = loaded.value[meta.id] ?? []
      const volumes = buildVolumes(meta.id, chapters)
      return {
        id: meta.id,
        label: meta.label,
        positioning: seriesBiblio(meta.id).positioning,
        chapters,
        total: chapters.length,
        chars: novelTotalChars(chapters),
        volumes,
        startNum: chapters[0]?.num ?? 1,
      }
    })
    .filter((item) => item.total > 0),
)

const totalChapters = computed(() => parts.value.reduce((sum, item) => sum + item.total, 0))
const totalChars = computed(() => parts.value.reduce((sum, item) => sum + item.chars, 0))

function novelLink(part: PartId, num: number) {
  return { name: 'novel' as const, params: { part, id: String(num) } }
}

function volumeLink(part: PartId, entry: VolumeEntry) {
  return novelLink(part, entry.items[0]?.num ?? 1)
}

function volumeRange(entry: VolumeEntry): string {
  const first = entry.items[0]?.num
  const last = entry.items[entry.items.length - 1]?.num
  if (first == null || last == null) return ''
  return first === last ? `第 ${first} 话` : `第 ${first}–${last} 话`
}


function releaseLabel(release: string): string {
  const [year, month] = release.split('-')
  return year && month ? `${year}.${month}` : ''
}

function wan(chars: number): string {
  return (chars / 10000).toFixed(1)
}
</script>

<template>
  <div class="index-page">
    <header class="index-bar">
      <RouterLink class="chip" :to="{ name: 'home' }">返回专题</RouterLink>
      <span class="bar-title">小说文稿 · 全部卷</span>
      <RouterLink class="chip" :to="{ name: 'part', params: { part: 'main' } }">漫画阅读</RouterLink>
    </header>

    <main class="index-main">
      <h1 class="page-title">小说文稿</h1>
      <p v-if="loading" class="lead">正在载入全部文稿索引…</p>
      <p v-else class="lead">
        本站共收录 {{ totalChapters }} 话文稿、约 {{ wan(totalChars) }} 万字，按原作逐话重写为叙述文本，非官方译本。
        下方按篇章与单行本分卷排列，点任意一卷从该卷第一话开始读。
      </p>

      <section v-for="item in parts" :key="item.id" class="part-block">
        <div class="part-head">
          <h2 class="part-name">{{ item.label }}</h2>
          <span class="part-meta">
            {{ item.total }} 话 · {{ item.volumes.length }} 卷 · 约 {{ wan(item.chars) }} 万字
          </span>
          <RouterLink class="start-link" :to="novelLink(item.id, item.startNum)">
            从第 {{ item.startNum }} 话开始 →
          </RouterLink>
        </div>
        <p class="part-positioning">{{ item.positioning }}</p>

        <div class="vol-grid">
          <RouterLink
            v-for="entry in item.volumes"
            :key="`${item.id}-${entry.volume}`"
            class="vol-card"
            :to="volumeLink(item.id, entry)"
          >
            <span class="vol-top">
              <span class="vol-no">第 {{ entry.volume }} 卷</span>
              <span v-if="entry.title" class="vol-title">{{ entry.title }}</span>
              <span class="vol-range">{{ volumeRange(entry) }}</span>
            </span>
            <span v-if="entry.note" class="vol-note">{{ entry.note }}</span>
            <span v-if="entry.release" class="vol-release">{{ releaseLabel(entry.release) }} 发行</span>
          </RouterLink>
        </div>
      </section>

      <p class="index-foot">文稿为二次整理的叙述文本，与漫画画面并非逐格对应；原作版权归 甘詰留太 / 白泉社 所有。</p>
    </main>
  </div>
</template>

<style scoped>
.index-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-bottom: 72px;
  background: var(--color-bg);
}

.index-bar {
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
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-display);
  font-size: 15px;
  letter-spacing: 0.08em;
  color: var(--color-muted);
}

.chip {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  color: var(--color-muted);
  font-size: 12.5px;
  transition: color 160ms ease, box-shadow 160ms ease;
}

.chip:hover {
  color: var(--color-accent-ink);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.28);
}

.index-main {
  max-width: 960px;
  margin: 0 auto;
  padding: clamp(26px, 5vw, 46px) clamp(18px, 4vw, 32px) 0;
}

.page-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(24px, 3.4vw, 30px);
  letter-spacing: 0.04em;
  color: var(--color-text);
}

.lead {
  margin: 12px 0 0;
  max-width: 60ch;
  font-size: 13.5px;
  line-height: 1.9;
  color: var(--color-muted);
}

.part-block {
  margin-top: 36px;
}

.part-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--color-hairline);
}

.part-name {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  letter-spacing: 0.04em;
  color: var(--color-text);
}

.part-meta {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
  opacity: 0.9;
}

.start-link {
  margin-left: auto;
  font-size: 12.5px;
  color: var(--color-accent-ink);
}

.part-positioning {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.8;
  color: var(--color-muted);
}

.vol-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(232px, 1fr));
  gap: 10px;
  margin-top: 16px;
}

.vol-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border-radius: var(--radius-card);
  background: var(--color-surface);
  box-shadow: var(--shadow-card), inset 0 0 0 1px var(--color-hairline);
  transition: transform 160ms var(--motion-ease), color 160ms ease;
}

.vol-card:hover {
  transform: translateY(-1px);
}

.vol-card:hover .vol-no {
  color: var(--color-accent-ink);
}

.vol-top {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.vol-no {
  flex: 0 0 auto;
  font-family: var(--font-display);
  font-size: 14.5px;
  letter-spacing: 0.04em;
  color: var(--color-text);
  transition: color 160ms ease;
}

.vol-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--color-muted);
}

.vol-range {
  flex: 0 0 auto;
  margin-left: auto;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
  opacity: 0.85;
}

.vol-note {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--color-muted);
  word-break: auto-phrase;
}

.vol-release {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
  opacity: 0.62;
}

.index-foot {
  margin: 44px 0 0;
  font-size: 11.5px;
  line-height: 1.8;
  color: var(--color-muted);
  opacity: 0.8;
  text-align: center;
}

@media (max-width: 720px) {
  .vol-grid {
    grid-template-columns: 1fr;
  }

  .start-link {
    flex: 1 0 100%;
    margin-left: 0;
    padding-top: 2px;
  }
}
</style>

<script setup lang="ts">
import { computed } from 'vue'
import BackLink from '@/components/BackLink.vue'
import { listParts } from '@/data/catalog'
import { thumb } from '@/data/thumb'
import { novelCatalog, novelTotalChars, type NovelChapterInfo } from '@/data/novel'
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
  items: NovelChapterInfo[]
}

/** 卷内简介：夏日篇／高校篇取作品资料里的整段，本篇取站内单行本简介 */
function volumeNote(part: PartId, volume: number): string {
  const summary = volumeSummary(part, volume)
  if (summary?.paragraphs.length) return summary.paragraphs[0]
  const blurb = mainVolumeBlurb(volume)
  return blurb?.[0] ?? ''
}

/**
 * 卷封面：用 catalog-meta.json 里预算好的「卷号 → 封面图」，不必为了卷头
 * 去下载整套封面图册（book1-covers 一份就 306KB）。
 */
const coverMaps = computed(() => {
  const maps = new Map<PartId, Map<number, string>>()
  for (const meta of listParts()) {
    const map = new Map<number, string>()
    for (const [num, url] of Object.entries(meta.volumeCovers)) {
      map.set(Number(num), thumb(url))
    }
    maps.set(meta.id, map)
  }
  return maps
})

function coverFor(part: PartId, volume: number): string {
  return coverMaps.value.get(part)?.get(volume) ?? ''
}

function buildVolumes(part: PartId, chapters: readonly NovelChapterInfo[]): VolumeEntry[] {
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

/** 卷卡只用清单（话号/卷号/字数）加静态资料（卷名/简介/发行日），不加载任何正文 */
const parts = computed(() =>
  listParts()
    .map((meta) => {
      const chapters = novelCatalog(meta.id)
      const volumes = buildVolumes(meta.id, chapters)
      return {
        id: meta.id,
        label: meta.label,
        positioning: seriesBiblio(meta.id).positioning,
        total: chapters.length,
        chars: novelTotalChars(meta.id),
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

/** 卡片右上角的小标签：话号区间，省掉「第…话」的冗余字 */
function volumeRangeShort(entry: VolumeEntry): string {
  const first = entry.items[0]?.num
  const last = entry.items[entry.items.length - 1]?.num
  if (first == null || last == null) return ''
  return first === last ? `${first} 话` : `${first}–${last} 话`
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
      <BackLink variant="icon" :to="{ name: 'home' }" label="返回专题" />
      <span class="bar-title">小说文稿 · 全部卷</span>
      <RouterLink class="chip" :to="{ name: 'search' }">搜索</RouterLink>
      <RouterLink class="chip" :to="{ name: 'part', params: { part: 'main' } }">漫画阅读</RouterLink>
    </header>

    <main class="index-main">
      <h1 class="page-title">小说文稿</h1>
      <p class="lead">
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
            <img
              v-if="coverFor(item.id, entry.volume)"
              class="vol-cover"
              :src="coverFor(item.id, entry.volume)"
              :alt="`第 ${entry.volume} 卷封面`"
              loading="lazy"
              decoding="async"
              width="56"
              height="80"
            />
            <span class="vol-body">
              <span class="vol-head">
                <span class="vol-no">第 {{ entry.volume }} 卷</span>
                <span class="vol-range">{{ volumeRangeShort(entry) }}</span>
              </span>
              <span v-if="entry.title" class="vol-title">{{ entry.title }}</span>
              <span v-if="entry.note" class="vol-note">{{ entry.note }}</span>
              <span v-if="entry.release" class="vol-release">{{ releaseLabel(entry.release) }} 发行</span>
            </span>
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
  border-radius: var(--radius-pill);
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
  grid-template-columns: repeat(auto-fill, minmax(276px, 1fr));
  gap: 10px;
  margin-top: 16px;
}

.vol-card {
  display: flex;
  align-items: stretch;
  gap: 12px;
  /* 卷册卡片的版面下限（图 + 两行字），不是控件高度 */
  min-height: 132px;
  padding: 14px 16px;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-card), inset 0 0 0 1px var(--color-hairline);
  transition: transform 160ms var(--motion-ease), color 160ms ease;
}

/* 卷封：固定 56×80，卡内留白里，不贴边 */
.vol-cover {
  flex: 0 0 auto;
  width: 56px;
  height: 80px;
  object-fit: cover;
  border-radius: var(--radius-sm);
  background: var(--color-frame);
  box-shadow: 0 1px 4px rgba(59, 42, 51, 0.16);
}

.vol-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.vol-card:hover {
  transform: translateY(-1px);
}

.vol-card:hover .vol-no {
  color: var(--color-accent-ink);
}

.vol-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.vol-no {
  flex: 0 0 auto;
  font-family: var(--font-display);
  font-size: 16px;
  letter-spacing: 0.04em;
  color: var(--color-text);
  transition: color 160ms ease;
}

/* 话号区间收成小胶囊，和卷号拉开层级 */
.vol-range {
  flex: 0 0 auto;
  margin-left: auto;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--color-frame);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.vol-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  color: var(--color-text);
  opacity: 0.86;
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

/* 发行年月贴底右对齐：同行卡片底边对齐，不随简介长短漂移 */
.vol-release {
  margin-top: auto;
  padding-top: 2px;
  align-self: flex-end;
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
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

  /* 单列时卡片很宽，封面跟着放大一点，否则左边空出一大块 */
  .vol-cover {
    width: 64px;
    height: 92px;
  }

  .start-link {
    flex: 1 0 100%;
    margin-left: 0;
    padding-top: 2px;
  }
}
</style>

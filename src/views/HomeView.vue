<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import PartCard from '@/components/PartCard.vue'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { useNovelProgress } from '@/composables/useNovelProgress'
import { useReadMarks } from '@/composables/useReadMarks'
import { useReadingProgress } from '@/composables/useReadingProgress'
import { getPartMeta, listParts } from '@/data/catalog'
import { thumb, HERO_THUMB } from '@/data/thumb'
import { novelCatalog } from '@/data/novel'
import { WORK } from '@/data/work'
import type { PartId } from '@/types/comic'

const parts = listParts()
const { latest: mangaLatest } = useReadingProgress()
const { latest: novelLatest } = useNovelProgress()
const marks = useReadMarks()
useDocumentTitle(null)
const DevConfigLink = import.meta.env.DEV
  ? defineAsyncComponent(() => import('@/components/DevConfigLink.vue'))
  : null

function resumeTo(part: string, id: string, page: number) {
  return {
    name: 'read' as const,
    query: { part, source: 'chapter', id, page: String(page) },
  }
}

type ResumeEntry = {
  kind: 'manga' | 'novel'
  at: number
  to: { name: 'read' | 'novel'; query?: Record<string, string>; params?: Record<string, string> }
  meta: string
}

/** 「本篇」是默认篇，标签里就不啰嗦，只有夏/高校篇才标出来 */
function partTag(part: PartId): string {
  return part === 'main' ? '' : getPartMeta(part).label
}

/** 漫画清单写「第12话」，文稿写「第 9 话」，续读行里统一成带空格的排法 */
function spacedNum(title: string) {
  return title.replace(/第(\d+)话/g, '第 $1 话')
}

/**
 * 首页给一个「接着上次读」的主入口：漫画和文稿分开存进度，
 * 谁更近就以谁为主按钮，另一个降级成一个次要按钮，不丢进度。
 */
const resumeEntries = computed<ResumeEntry[]>(() => {
  const list: ResumeEntry[] = []
  const manga = mangaLatest.value
  if (manga) {
    list.push({
      kind: 'manga',
      at: manga.at,
      to: resumeTo(manga.part, manga.id, manga.page),
      meta: ['漫画', partTag(manga.part), spacedNum(manga.title), `第 ${manga.page} 页`]
        .filter(Boolean)
        .join(' · '),
    })
  }
  const novel = novelLatest.value
  if (novel) {
    const info = novelCatalog(novel.part).find((item) => item.num === novel.num)
    const minutes = info ? Math.max(1, Math.round(info.chars / 400)) : 0
    list.push({
      kind: 'novel',
      at: novel.at,
      to: { name: 'novel', params: { part: novel.part, id: String(novel.num) } },
      meta: [
        '文稿',
        partTag(novel.part),
        `第 ${novel.num} 话 ${novel.title}`,
        minutes ? `${minutes} 分钟` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    })
  }
  return list.sort((a, b) => b.at - a.at)
})

const resumePrimary = computed(() => resumeEntries.value[0] ?? null)
const resumeSecondary = computed(() => resumeEntries.value[1] ?? null)
</script>

<template>
  <div class="page home">
    <section class="hero">
      <div class="hero-visual">
        <img
          class="hero-cover"
          :src="HERO_THUMB"
          :alt="WORK.title"
          width="828"
          height="1200"
          fetchpriority="high"
        />
      </div>
      <div class="hero-copy">
        <p class="eyebrow muted">甘詰留太 · 白泉社</p>
        <h1 class="display-title">{{ WORK.title }}</h1>
        <ul class="tags" aria-label="标签">
          <li v-for="tag in WORK.tags" :key="tag">{{ tag }}</li>
        </ul>
        <p class="synopsis">{{ WORK.synopsis }}</p>
        <div class="hero-actions">
          <RouterLink v-if="resumePrimary" class="btn" :to="resumePrimary.to">
            继续阅读
          </RouterLink>
          <RouterLink
            class="btn"
            :class="{ 'btn-quiet': resumePrimary }"
            :to="{ name: 'part', params: { part: 'main' } }"
          >
            进入本篇
          </RouterLink>
          <RouterLink class="btn btn-quiet" :to="{ name: 'world' }">世界观</RouterLink>
          <RouterLink class="btn btn-quiet" :to="{ name: 'novel-index' }">小说文稿</RouterLink>
          <RouterLink class="btn btn-quiet" :to="{ name: 'search' }">搜索</RouterLink>
          <RouterLink v-if="resumeSecondary" class="btn btn-quiet" :to="resumeSecondary.to">
            继续{{ resumeSecondary.kind === 'manga' ? '漫画' : '文稿' }}
          </RouterLink>
        </div>
        <p v-if="resumePrimary" class="resume-note muted">{{ resumePrimary.meta }}</p>
      </div>
    </section>

    <section class="parts">
      <h2 class="section-title display-title">三个篇</h2>
      <div class="part-grid">
        <PartCard
          v-for="part in parts"
          :key="part.id"
          :label="part.label"
          :cover-url="thumb(part.coverUrl)"
          :chapters="part.counts.chapters"
          :covers="part.counts.covers"
          :pictures="part.counts.pictures"
          :dual="part.counts.dual"
          :read="marks.readCount(part.id)"
          :to="`/part/${part.id}`"
        />
      </div>
    </section>

    <component :is="DevConfigLink" v-if="DevConfigLink" />
  </div>
</template>

<style scoped>
.hero {
  display: grid;
  grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
  gap: 36px;
  align-items: end;
  margin-bottom: 48px;
  padding: 8px 0 12px;
}

.hero-visual {
  background: var(--color-frame);
  border-radius: var(--radius-lg);
  padding: 16px;
  box-shadow: var(--shadow-card);
}

.hero-cover {
  display: block;
  width: 100%;
  height: auto;
  max-height: min(68vh, 520px);
  object-fit: contain;
  border-radius: var(--radius-md);
}

.eyebrow {
  font-size: 14px;
  letter-spacing: 0.04em;
  margin-bottom: 10px;
}

.hero-copy h1 {
  font-size: clamp(28px, 4vw, 44px);
  line-height: 1.25;
  text-wrap: balance;
  margin-bottom: 16px;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  list-style: none;
  padding: 0;
  margin: 0 0 18px;
}

.tags li {
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  background: var(--color-frame);
  color: var(--color-muted);
  font-size: 13px;
}

.synopsis {
  margin: 0 0 24px;
  max-width: 36em;
  font-size: 16px;
  line-height: 1.7;
  color: var(--color-text);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.btn-quiet {
  background: transparent;
  color: var(--color-text);
  box-shadow: inset 0 0 0 1px var(--color-hairline);
}

.btn-quiet:hover {
  background: var(--color-hover-soft);
  box-shadow:
    inset 0 0 0 1px var(--color-hairline),
    var(--shadow-btn);
}

.btn-quiet:active {
  box-shadow: inset 0 0 0 1px var(--color-hairline);
}

/* 单行截断：话名可能很长，宁可省略也不要折成两行把按钮挤下去 */
.resume-note {
  margin-top: 10px;
  max-width: 100%;
  font-size: 13px;
  line-height: 1.6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.section-title {
  font-size: 22px;
  margin-bottom: 16px;
}

.part-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

@media (max-width: 800px) {
  .hero {
    grid-template-columns: 1fr;
    gap: 20px;
    align-items: start;
  }

  .hero-visual {
    max-width: 280px;
  }

  .part-grid {
    grid-template-columns: 1fr;
  }
}
</style>

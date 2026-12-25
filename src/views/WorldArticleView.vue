<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import BackLink from '@/components/BackLink.vue'
import ProseContent from '@/components/ProseContent.vue'
import { outlineOf, parseProse } from '@/components/prose'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import {
  WORLD_ARTICLES,
  WORLD_ARTICLE_SOURCE,
  articleNeighbors,
  findWorldArticle,
  loadArticleBody,
} from '@/data/worldAnalysis'

const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const article = computed(() => findWorldArticle(slug.value))
const neighbors = computed(() => articleNeighbors(slug.value))

useDocumentTitle(() =>
  article.value ? `${article.value.kicker} · ${article.value.title}` : '原著拆解',
)

const index = computed(() => WORLD_ARTICLES.findIndex((item) => item.slug === slug.value))

const source = computed(() => article.value?.source ?? WORLD_ARTICLE_SOURCE)

// 正文按篇异步取：列表页不再为十五篇正文付下载费
const body = ref('')
const bodyLoading = ref(true)

watch(
  slug,
  async (next) => {
    bodyLoading.value = true
    const text = await loadArticleBody(next)
    if (slug.value !== next) return
    body.value = text
    bodyLoading.value = false
  },
  { immediate: true },
)

// 正文首行是原文的一级标题，页头已经展示过，渲染时去掉避免重复
const bodyText = computed(() => body.value.replace(/^\s*#{1,2}\s+[^\n]*\n+/, ''))

/** 长文目录：取二级/三级标题与自动锚点，最少三节才出目录 */
const outline = computed(() => outlineOf(parseProse(bodyText.value), 3))
const showOutline = computed(() => outline.value.length >= 3)

/** 目录收起时露几个篇名，否则一条白条看着像空占位 */
const tocPreview = computed(() =>
  outline.value
    .filter((item) => item.level === 2)
    .slice(0, 3)
    .map((item) => item.text)
    .join(' · '),
)

/** 标题尾部的年份括号单独成块，窄屏换行时不会把人名切成两段 */
const titleParts = computed(() => {
  const raw = article.value?.title ?? ''
  const matched = /^(.*?)\s*[（(](\d{4})[）)]$/.exec(raw)
  return matched ? { main: matched[1], year: matched[2] } : { main: raw, year: '' }
})

/**
 * 带冒号的长标题是「栏目 + 人名」结构，用 balance 会从人名中间断开，只能贪心排满；
 * 不带冒号的单句标题可以 balance，避免末行只剩「么？」这种孤字。
 */
const canBalanceTitle = computed(() => !/[：:]/.test(article.value?.title ?? ''))
</script>

<template>
  <div class="page article-page">
    <nav class="top">
      <BackLink
        :to="{ name: 'world', hash: '#world-analysis' }"
        label="返回世界观"
      />
    </nav>

    <template v-if="article">
      <header class="article-head">
        <p class="kicker muted">
          {{ article.kicker }}
          <span class="ordinal">
            {{ String(index + 1).padStart(2, '0') }} / {{ String(WORLD_ARTICLES.length).padStart(2, '0') }}
          </span>
        </p>
        <h1 class="display-title" :class="{ 'is-balanced': canBalanceTitle }">
          {{ titleParts.main
          }}<span v-if="titleParts.year" class="title-year">（{{ titleParts.year }}）</span>
        </h1>
        <p class="summary muted">{{ article.summary }}</p>
      </header>

      <details v-if="showOutline" class="toc card" :open="outline.length <= 8">
        <summary class="toc-summary">
          <span class="toc-title display-title">目录</span>
          <span class="toc-count muted">{{ outline.length }} 节</span>
          <span class="toc-preview muted">{{ tocPreview }}</span>
        </summary>
        <ol class="toc-list">
          <li
            v-for="item in outline"
            :key="item.id"
            :class="{ 'is-sub': item.level === 3 }"
          >
            <a :href="`#${item.id}`">{{ item.text }}</a>
          </li>
        </ol>
      </details>

      <article class="article-body card">
        <ProseContent v-if="!bodyLoading" :text="bodyText" />
        <div v-else class="body-loading skeleton" aria-live="polite">
          <span class="muted">正文加载中…</span>
        </div>
      </article>

      <nav class="pager" aria-label="前后篇">
        <RouterLink
          v-if="neighbors.prev"
          class="pager-item card"
          :to="{ name: 'world-article', params: { slug: neighbors.prev.slug } }"
        >
          <span class="pager-label muted">上一篇</span>
          <span class="pager-title">{{ neighbors.prev.title }}</span>
        </RouterLink>
        <RouterLink
          v-if="neighbors.next"
          class="pager-item card is-next"
          :to="{ name: 'world-article', params: { slug: neighbors.next.slug } }"
        >
          <span class="pager-label muted">下一篇</span>
          <span class="pager-title">{{ neighbors.next.title }}</span>
        </RouterLink>
      </nav>

      <footer class="source muted">
        <template v-if="source.kind === 'excerpt'">
          摘录并翻译自「{{ source.title }}」，译文整理于 {{ source.capturedAt }}，
          <a :href="source.url" target="_blank" rel="noopener noreferrer">查看原文</a>。
          按原文顺序摘译，供阅读理解，不作商业使用。
        </template>
        <template v-else>
          整理自对话记录「{{ source.title }}」，摘录于 {{ source.capturedAt }}，
          <a :href="source.url" target="_blank" rel="noopener noreferrer">查看原始分享</a>。
          文字为原对话的整理誊录，仅作阅读与改编参考。
        </template>
      </footer>
    </template>

    <section v-else class="missing card">
      <h1 class="display-title">这篇还没写</h1>
      <p class="muted">地址里的文章标识对不上，回到世界观页面挑一篇。</p>
      <RouterLink class="btn" :to="{ name: 'world' }">回到世界观</RouterLink>
    </section>
  </div>
</template>

<style scoped>
/* 长文收窄成阅读栏：正文约 640px，中文一行 40 字左右 */
.article-page {
  max-width: 720px;
}

.top {
  margin-bottom: 26px;
}

.article-head {
  margin-bottom: 24px;
}

.kicker {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 13px;
  letter-spacing: 0.04em;
  margin-bottom: 10px;
}

.ordinal {
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  opacity: 0.7;
}

.article-head h1 {
  font-size: clamp(25px, 3.6vw, 34px);
  line-height: 1.35;
  margin-bottom: 12px;
  /* 默认贪心排满（先把第一行填满），断点落在标点后，不切人名 */
  word-break: auto-phrase;
}

/* 单句标题（无冒号）才允许 balance，避免末行只剩两三个字 */
.article-head h1.is-balanced {
  text-wrap: balance;
}

/* 长文目录：收起时只有一行，展开后按章节列出 */
.toc {
  margin: 0 0 18px;
  padding: 0 18px;
}

.toc-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
  padding: 12px 0;
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.toc-summary::-webkit-details-marker {
  display: none;
}

.toc-summary::before {
  content: '▸';
  flex: none;
  color: var(--color-accent-ink);
  font-size: 11px;
  transition: transform var(--motion-duration) var(--motion-ease);
}

.toc[open] .toc-summary::before {
  transform: rotate(90deg);
}

/* 收起时只露前三个篇名，展开后完全隐藏 */
.toc-preview {
  display: none;
  flex: 1 0 100%;
  font-size: 12.5px;
  line-height: 1.7;
}

.toc:not([open]) .toc-preview {
  display: block;
}

.toc-title {
  font-size: 15px;
}

.toc-count {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.toc-list {
  margin: 0 0 14px;
  padding: 0 0 0 20px;
  display: grid;
  gap: 7px;
  font-size: 13px;
  line-height: 1.6;
}

.toc-list a {
  color: var(--color-text);
  text-decoration: none;
  border-bottom: 1px solid transparent;
  transition: color var(--motion-duration) ease, border-color var(--motion-duration) ease;
}

.toc-list a:hover {
  color: var(--color-accent-ink);
  border-bottom-color: rgba(176, 61, 110, 0.4);
}

.toc-list li.is-sub {
  margin-left: 14px;
  font-size: 12.5px;
  color: var(--color-muted);
}

.toc-list li.is-sub a {
  color: var(--color-muted);
}

.summary {
  font-size: 14px;
  line-height: 1.8;
  max-width: 40em;
  /* 与标题同一套断行策略：先排满再折行，标点不留在行首 */
  word-break: auto-phrase;
}

.title-year {
  white-space: nowrap;
}

.article-body {
  padding: 32px clamp(20px, 4vw, 40px) 34px;
}

/* 正文按篇异步取，占位留一层骨架，避免版心先塌后跳 */
.body-loading {
  min-height: 46vh;
  display: grid;
  place-items: center;
  border-radius: var(--radius-card);
  --skeleton-highlight: rgba(255, 255, 255, 0.12);
}

.pager {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
  margin-top: 24px;
}

.pager-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 15px 18px;
  transition:
    transform var(--motion-duration) var(--motion-ease),
    box-shadow var(--motion-duration) ease;
}

.pager-item:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 28px rgba(59, 42, 51, 0.12);
}

.pager-label {
  font-size: 12px;
  letter-spacing: 0.06em;
}

.pager-title {
  font-size: 14.5px;
  line-height: 1.5;
  color: var(--color-accent-ink);
}

.source {
  margin-top: 26px;
  font-size: 12.5px;
  line-height: 1.8;
}

.source a {
  color: var(--color-accent-ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.missing {
  display: grid;
  gap: 14px;
  justify-items: start;
  padding: 32px;
}

.missing h1 {
  font-size: 24px;
}

.missing .btn {
  margin-top: 6px;
}

@media (max-width: 720px) {
  .article-body {
    padding: 22px 18px 26px;
  }

  .pager {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pager-item:hover {
    transform: none;
  }
}
</style>


<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ProseContent from '@/components/ProseContent.vue'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import {
  WORLD_ARTICLES,
  WORLD_ARTICLE_SOURCE,
  articleNeighbors,
  findWorldArticle,
} from '@/data/worldAnalysis'

const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const article = computed(() => findWorldArticle(slug.value))
const neighbors = computed(() => articleNeighbors(slug.value))

useDocumentTitle(() => (article.value ? `原著拆解 · ${article.value.title}` : '原著拆解'))

const index = computed(() => WORLD_ARTICLES.findIndex((item) => item.slug === slug.value))

const source = computed(() => article.value?.source ?? WORLD_ARTICLE_SOURCE)

// 正文首行是原文的一级标题，页头已经展示过，渲染时去掉避免重复
const bodyText = computed(() => (article.value?.body ?? '').replace(/^\s*#{1,2}\s+[^\n]*\n+/, ''))
</script>

<template>
  <div class="page article-page">
    <nav class="top">
      <RouterLink class="back muted" :to="{ name: 'world', hash: '#world-analysis' }">
        返回世界观
      </RouterLink>
    </nav>

    <template v-if="article">
      <header class="article-head">
        <p class="kicker muted">
          {{ article.kicker }}
          <span class="ordinal">
            {{ String(index + 1).padStart(2, '0') }} / {{ String(WORLD_ARTICLES.length).padStart(2, '0') }}
          </span>
        </p>
        <h1 class="display-title">{{ article.title }}</h1>
        <p class="summary muted">{{ article.summary }}</p>
      </header>

      <article class="article-body card">
        <ProseContent :text="bodyText" />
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
        整理自对话记录「{{ source.title }}」，摘录于 {{ source.capturedAt }}，
        <a :href="source.url" target="_blank" rel="noopener noreferrer">查看原始分享</a>。
        文字为原对话的整理誊录，仅作阅读与改编参考。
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
/* 长文收窄成阅读栏，行宽控制在 40 字上下 */
.article-page {
  max-width: 860px;
}

.top {
  margin-bottom: 26px;
}

.back {
  display: inline-block;
  font-size: 14px;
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
  text-wrap: balance;
}

.summary {
  font-size: 14px;
  line-height: 1.8;
  max-width: 40em;
}

.article-body {
  padding: 32px clamp(20px, 4vw, 40px) 34px;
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
  color: var(--color-accent);
}

.source {
  margin-top: 26px;
  font-size: 12.5px;
  line-height: 1.8;
}

.source a {
  color: var(--color-accent);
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

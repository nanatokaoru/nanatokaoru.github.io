<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { isPartId } from '@/data/catalog'
import {
  getNovelChapter,
  listNovelChapters,
  novelNeighbors,
  novelTotalChars,
} from '@/data/novel'
import { useDocumentTitle } from '@/composables/useDocumentTitle'

const route = useRoute()

const part = computed(() => {
  const value = String(route.params.part ?? '')
  return isPartId(value) ? value : null
})

const num = computed(() => {
  const n = Number(route.params.id)
  return Number.isInteger(n) ? n : -1
})

const chapter = computed(() => (part.value ? getNovelChapter(part.value, num.value) : null))
const neighbors = computed(() =>
  part.value ? novelNeighbors(part.value, num.value) : { prev: null, next: null },
)
const catalog = computed(() => (part.value ? listNovelChapters(part.value) : []))
const totalChars = computed(() => (part.value ? novelTotalChars(part.value) : 0))
const tocOpen = ref(false)

const readMinutes = computed(() => {
  if (!chapter.value) return 0
  return Math.max(1, Math.round(chapter.value.chars / 400))
})

useDocumentTitle(() => (chapter.value ? `第${chapter.value.num}话 ${chapter.value.title}` : '小说文稿'))

const mangaLink = computed(() => {
  if (!part.value) return { name: 'home' as const }
  return {
    name: 'read' as const,
    query: { part: part.value, source: 'chapter', id: String(num.value) },
  }
})

function novelLink(n: number) {
  return { name: 'novel' as const, params: { part: part.value, id: String(n) } }
}
</script>

<template>
  <div class="novel-page">
    <header class="novel-bar">
      <RouterLink v-if="part" class="chip" :to="{ name: 'part', params: { part } }">
        返回篇章
      </RouterLink>
      <RouterLink v-else class="chip" :to="{ name: 'home' }">返回专题</RouterLink>

      <span class="bar-title">小说文稿</span>

      <button
        v-if="catalog.length"
        type="button"
        class="chip"
        :aria-expanded="tocOpen"
        @click="tocOpen = !tocOpen"
      >
        {{ tocOpen ? '收起目录' : `目录 · ${catalog.length} 话` }}
      </button>
    </header>

    <nav v-if="tocOpen && catalog.length" class="toc" aria-label="文稿目录">
      <RouterLink
        v-for="item in catalog"
        :key="item.num"
        class="toc-item"
        :class="{ current: item.num === num }"
        :to="novelLink(item.num)"
      >
        <span class="toc-num">{{ String(item.num).padStart(2, '0') }}</span>
        <span class="toc-name">{{ item.title }}</span>
      </RouterLink>
    </nav>

    <main v-if="chapter" class="sheet">
      <p class="meta">
        第 {{ chapter.num }} 话
        <span class="dot">·</span>
        第 {{ chapter.volume }} 卷
        <span class="dot">·</span>
        约 {{ chapter.chars }} 字
        <span class="dot">·</span>
        {{ readMinutes }} 分钟
      </p>
      <h1 class="title">{{ chapter.title }}</h1>

      <article class="prose">
        <p v-for="(text, i) in chapter.paragraphs" :key="i">{{ text }}</p>
      </article>

      <footer class="sheet-foot">
        <RouterLink class="act" :to="mangaLink">对照漫画这一话</RouterLink>
        <span class="hint">文稿为本站根据原作逐话重写的叙述文本，非官方译本。</span>
      </footer>

      <nav class="pager" aria-label="文稿翻页">
        <RouterLink v-if="neighbors.prev" class="pager-link prev" :to="novelLink(neighbors.prev.num)">
          <span class="pager-label">上一话</span>
          <span class="pager-name">{{ neighbors.prev.title }}</span>
        </RouterLink>
        <span v-else class="pager-link is-empty" aria-hidden="true" />

        <RouterLink v-if="neighbors.next" class="pager-link next" :to="novelLink(neighbors.next.num)">
          <span class="pager-label">下一话</span>
          <span class="pager-name">{{ neighbors.next.title }}</span>
        </RouterLink>
        <span v-else class="pager-link is-empty" aria-hidden="true" />
      </nav>

      <p v-if="totalChars" class="footnote">本站已收录 {{ catalog.length }} 话文稿，共约 {{ totalChars }} 字。</p>
    </main>

    <main v-else class="sheet empty">
      <h1 class="title">这一话还没有文稿</h1>
      <p class="lede">文稿按话陆续补写中，先看漫画或回到章节目录。</p>
      <RouterLink class="act" :to="mangaLink">去看漫画</RouterLink>
    </main>
  </div>
</template>

<style scoped>
.novel-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-bottom: 72px;
  background:
    radial-gradient(120% 60% at 50% 0%, #fff 0%, rgba(255, 255, 255, 0) 60%),
    var(--color-bg);
}

.novel-bar {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px clamp(16px, 4vw, 40px);
  background: rgba(255, 247, 249, 0.86);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(59, 42, 51, 0.06);
}

.bar-title {
  flex: 1;
  min-width: 0;
  font-family: var(--font-display);
  font-size: 15px;
  letter-spacing: 0.08em;
  color: var(--color-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chip {
  flex: 0 0 auto;
  height: 32px;
  display: inline-flex;
  align-items: center;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
  color: var(--color-muted);
  font-size: 12.5px;
  cursor: pointer;
  transition: color 160ms ease, box-shadow 160ms ease;
}

.chip:hover {
  color: var(--color-accent);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.28);
}

.toc {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 6px;
  max-width: 720px;
  margin: 18px auto 0;
  padding: 0 clamp(16px, 4vw, 24px);
}

.toc-item {
  display: flex;
  gap: 8px;
  align-items: baseline;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--color-muted);
  background: rgba(255, 255, 255, 0.7);
}

.toc-item:hover {
  color: var(--color-accent);
}

.toc-item.current {
  color: var(--color-accent);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.24);
}

.toc-num {
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  opacity: 0.7;
}

.sheet {
  max-width: 720px;
  margin: 0 auto;
  padding: clamp(28px, 6vw, 56px) clamp(20px, 5vw, 32px) 48px;
}

.meta {
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

.dot {
  margin: 0 6px;
  opacity: 0.5;
}

.title {
  margin: 18px 0 40px;
  font-family: var(--font-display);
  font-size: clamp(26px, 5vw, 34px);
  line-height: 1.35;
  letter-spacing: 0.04em;
  color: var(--color-text);
}

.prose {
  font-family: var(--font-display);
  font-size: 17.5px;
  line-height: 2;
  color: #3b2a33;
  text-align: justify;
}

.prose p {
  text-indent: 2em;
  margin-bottom: 0.4em;
  word-break: auto-phrase;
}

.sheet-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  margin-top: 44px;
  padding-top: 20px;
  border-top: 1px solid var(--color-frame);
}

.act {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--color-accent);
  color: #fff;
  font-size: 13px;
  box-shadow: var(--shadow-btn);
  transition: background 160ms ease;
}

.act:hover {
  background: #9c345f;
}

.hint {
  flex: 1 1 220px;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--color-muted);
  opacity: 0.85;
}

.pager {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 28px;
}

.pager-link {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: var(--radius-card);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
  transition: transform 200ms var(--motion-ease);
}

.pager-link:not(.is-empty):hover {
  transform: translateY(-2px);
}

.pager-link.next {
  text-align: right;
}

.pager-link.is-empty {
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--color-frame);
}

.pager-label {
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--color-muted);
}

.pager-name {
  font-family: var(--font-display);
  font-size: 15px;
}

.footnote {
  margin-top: 24px;
  font-size: 11.5px;
  color: var(--color-muted);
  text-align: center;
}

.empty {
  text-align: center;
  padding-top: 20vh;
}

.empty .title {
  margin-bottom: 12px;
}

.lede {
  margin-bottom: 24px;
  color: var(--color-muted);
  font-size: 14px;
}

@media (max-width: 720px) {
  .prose {
    font-size: 16.5px;
    line-height: 1.95;
  }

  .title {
    margin-bottom: 28px;
  }

  .pager {
    grid-template-columns: 1fr;
  }

  .pager-link.next {
    text-align: left;
  }
}
</style>

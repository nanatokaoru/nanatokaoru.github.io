<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useImagesReady } from '@/composables/useImagesReady'
import { thumb } from '@/data/thumb'

const props = defineProps<{
  num: number
  chapterName?: string
  leftImageUrl: string
  to: string | Record<string, unknown>
  current?: boolean
  /** 这一话已有小说文稿 */
  novel?: boolean
}>()

/**
 * 卡片里只有 160px 宽，用 360px 的缩略图（DPR2 下正好），别把整页扫描图拖进目录。
 *
 * `loading="lazy"` 在 WebKit 上并不真的省：篇章页一铺 160 多张，没滚动就会
 * 全部请求一遍，5.8MB。这里自己拿 IntersectionObserver 卡一道，离视口还有
 * 一屏（500px）时才挂 src。
 */
const cardEl = ref<HTMLElement | null>(null)
const nearView = ref(false)
let observer: IntersectionObserver | null = null

const src = computed(() => (nearView.value ? thumb(props.leftImageUrl) : ''))
const { ready, settle } = useImagesReady(() => [src.value])

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined' || !cardEl.value) {
    nearView.value = true
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      nearView.value = true
      observer?.disconnect()
      observer = null
    },
    { rootMargin: '500px 0px' },
  )
  observer.observe(cardEl.value)
})

onUnmounted(() => {
  observer?.disconnect()
  observer = null
})
</script>

<template>
  <RouterLink
    class="chapter-card card"
    :class="{ current }"
    :to="to"
    :aria-current="current ? 'page' : undefined"
  >
    <div ref="cardEl" class="frame skeleton" :class="{ 'is-ready': ready }">
      <img
        v-if="nearView"
        :src="src"
        :alt="chapterName || `第${num}话`"
        loading="lazy"
        decoding="async"
        @load="settle"
        @error="settle"
      />
    </div>
    <div class="title">
      <span class="num">
        第{{ num }}话
        <span v-if="novel" class="doc-badge" title="这一话已有小说文稿">文</span>
        <span v-if="current" class="badge">在读</span>
      </span>
      <span class="name">{{ chapterName }}</span>
    </div>
  </RouterLink>
</template>

<style scoped>
.chapter-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  /*
   * 篇章页一次铺 160 多张卡（页面高 3 万多 px），屏幕外的卡没必要参与布局和绘制。
   * auto 关键字会在首次渲染后记住真实高度，估算值只在「还没渲染过的区域」生效。
   */
  content-visibility: auto;
  contain-intrinsic-size: auto 300px;
  transition:
    transform var(--motion-duration) var(--motion-ease),
    box-shadow var(--motion-duration) ease;
}

/* 宽屏一行放得下更多卡，单卡更矮，估算值跟着收 */
@media (min-width: 720px) {
  .chapter-card {
    contain-intrinsic-size: auto 268px;
  }
}

.chapter-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 28px rgba(59, 42, 51, 0.12);
}

.chapter-card .frame img {
  transition: transform 280ms var(--motion-ease);
}

.chapter-card:hover .frame img {
  transform: scale(1.03);
}

.chapter-card.current {
  box-shadow:
    0 0 0 2px var(--color-accent),
    0 10px 24px rgba(176, 61, 110, 0.18);
}

.frame {
  aspect-ratio: 3 / 4.2;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-frame);
  padding: 8px;
  overflow: hidden;
}

img {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
}

.title {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px 14px;
}

.num {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

.badge {
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: rgba(176, 61, 110, 0.12);
  color: var(--color-accent-ink);
  font-size: 11px;
}

.doc-badge {
  display: inline-block;
  margin-left: 4px;
  padding: 0 4px;
  border-radius: var(--radius-xs);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.35);
  color: var(--color-accent-ink);
  font-size: 10px;
  line-height: 1.5;
  vertical-align: 1px;
}

.name {
  font-size: 14px;
  line-height: 1.35;
  /*
   * 固定两行高度：章节名有一行的也有两行的，若按内容撑高，同一行的卡片底边就参差不齐。
   * 名字超过两行仍按两行截断（-webkit-line-clamp），空名字也占住这块高度。
   */
  height: 2.7em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

@media (prefers-reduced-motion: reduce) {
  .chapter-card:hover,
  .chapter-card:hover .frame img {
    transform: none;
  }
}
</style>

<script setup lang="ts">
import { useImagesReady } from '@/composables/useImagesReady'

const props = defineProps<{
  label: string
  coverUrl: string
  chapters: number
  covers: number
  pictures: number
  dual: number
  to: string
  /** 这个篇已经读过多少话；0 表示还没开始，不显示 */
  read?: number
}>()

const { ready, settle } = useImagesReady(() => [props.coverUrl])
</script>

<template>
  <RouterLink class="part-card card" :to="to">
    <div class="cover-frame skeleton" :class="{ 'is-ready': ready }">
      <img class="cover" :src="coverUrl" :alt="label" loading="lazy" @load="settle" @error="settle" />
    </div>
    <div class="body">
      <h2 class="display-title">{{ label }}</h2>
      <ul class="counts" :aria-label="label + '数量'">
        <li><strong>{{ chapters }}</strong> 话</li>
        <li><strong>{{ covers }}</strong> 封面</li>
        <li><strong>{{ pictures }}</strong> 彩图</li>
        <li><strong>{{ dual }}</strong> 双页</li>
      </ul>
      <p class="read-line" :class="{ 'is-empty': !read }">
        <span>已读 <strong>{{ read || 0 }}</strong> / {{ chapters }} 话</span>
        <span class="read-pct">{{ Math.round(((read || 0) / chapters) * 100) }}%</span>
      </p>
    </div>
  </RouterLink>
</template>

<style scoped>
.part-card {
  display: block;
  overflow: hidden;
  transition:
    transform var(--motion-duration) var(--motion-ease),
    box-shadow var(--motion-duration) ease;
}

.part-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 28px rgba(59, 42, 51, 0.12);
}

.part-card .cover {
  transition: transform 280ms var(--motion-ease);
}

.part-card:hover .cover {
  transform: scale(1.03);
}

/* 同 ChapterCard：比例框用 padding 撑，iOS 上 flex 容器里的 aspect-ratio 会失效 */
.cover-frame {
  position: relative;
  height: 0;
  padding-bottom: 140%; /* 3 : 4.2 */
  background: var(--color-frame);
  overflow: hidden;
}

.cover {
  position: absolute;
  inset: 12px;
  width: calc(100% - 24px);
  height: calc(100% - 24px);
  object-fit: contain;
  display: block;
}

.body {
  padding: 14px 16px 18px;
}

h2 {
  font-size: 22px;
  margin-bottom: 10px;
}

.counts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  list-style: none;
  padding: 0;
  margin: 0;
  font-size: 13px;
  color: var(--color-muted);
}

.counts strong {
  font-weight: 600;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

/* 读没读过都占这一行：三张卡高度必须一致，只是没读过的把内容藏起来 */
.read-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin: 12px 0 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.read-line.is-empty {
  visibility: hidden;
}

.read-line strong {
  font-weight: 600;
  color: var(--color-text);
}

.read-pct {
  letter-spacing: 0.02em;
}

@media (prefers-reduced-motion: reduce) {
  .part-card:hover,
  .part-card:hover .cover {
    transform: none;
  }
}
</style>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/**
 * 全站统一的「返回上一级」入口。
 *
 * 两档形态按位置分，不是风格任选：
 * - icon：固定在顶栏、全屏工具条里。位置本身已经表达「退回」，32px 方形最省地方，
 *   窄屏不会和标题抢行。
 * - text：正文上方的返回链。这里没有位置语义，必须靠「← 返回专题」把去向写清楚。
 *
 * 两者共用同一颗箭头、同一 32px 触控高度、同一 aria-label 规则；
 * 唯一例外是全屏阅读里的 history 回退（行为不同，不是导航到某个路由）。
 */
const props = withDefaults(
  defineProps<{
    to: RouteLocationRaw
    /** 完整动作名，同时用作可见文字与 aria-label，如「返回专题」 */
    label: string
    variant?: 'text' | 'icon'
  }>(),
  { variant: 'text' },
)
</script>

<template>
  <RouterLink
    class="back-link"
    :class="`is-${props.variant}`"
    :to="props.to"
    :aria-label="props.label"
    :title="props.label"
  >
    <svg class="back-arrow" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M12.5 8H3.6" />
      <path d="M7.2 3.6 3.2 8l4 4.4" />
    </svg>
    <span v-if="props.variant === 'text'" class="back-label">{{ props.label }}</span>
  </RouterLink>
</template>

<style scoped>
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  color: var(--color-muted);
  font-size: 14px;
  line-height: 1;
  text-decoration: none;
  border-radius: var(--radius-pill);
  transition:
    color 160ms ease,
    box-shadow 160ms ease,
    background 160ms ease;
}

.back-link.is-text {
  padding: 0 2px 0 0;
  margin-left: -2px;
}

.back-link.is-text:hover {
  color: var(--color-accent-ink);
}

/* 顶栏形态：和顶栏的目录按钮同一套 chip 外观 */
.back-link.is-icon {
  width: 32px;
  justify-content: center;
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
}

.back-link.is-icon:hover {
  color: var(--color-accent-ink);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.28);
}

.back-link:focus-visible {
  outline: 2px solid var(--color-accent-ink);
  outline-offset: 2px;
}

.back-arrow {
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.back-label {
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .back-link {
    transition: none;
  }
}
</style>

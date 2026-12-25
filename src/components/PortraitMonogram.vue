<script setup lang="ts">
import { computed } from 'vue'

/**
 * 没有立绘的角色用的字母块占位：同尺寸、同圆角的浅色块，
 * 中间一个大写首字母加一道细线，看着像档案卡上的钤印，
 * 而不是「图片加载失败」。
 * 不放罗马字名：站内 id 有的是真名缩写、有的是拼音缩写，混着排反而像写错。
 */
const props = defineProps<{
  id: string
  label?: string
}>()

const initial = computed(() => (props.id || '?').charAt(0).toUpperCase())
</script>

<template>
  <div class="monogram" role="img" :aria-label="label ?? initial">
    <span class="letter display-title" aria-hidden="true">{{ initial }}</span>
    <span class="rule" aria-hidden="true" />
  </div>
</template>

<style scoped>
.monogram {
  container-type: inline-size;
  display: flex;
  width: 100%;
  height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9%;
  padding: 14% 10%;
  border-radius: var(--radius-md);
  background-color: var(--color-frame);
  background-image: radial-gradient(120% 92% at 50% 0%, rgba(176, 61, 110, 0.18), transparent 72%);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.18);
  color: var(--color-accent-ink);
  overflow: hidden;
}

.letter {
  font-size: clamp(38px, 48cqw, 76px);
  line-height: 0.9;
  letter-spacing: 0.02em;
  opacity: 0.5;
}

.rule {
  width: 34%;
  height: 1px;
  background: currentColor;
  opacity: 0.3;
}
</style>

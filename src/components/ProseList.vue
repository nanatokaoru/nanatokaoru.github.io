<script setup lang="ts">
import type { ListItem } from './prose'

defineProps<{ ordered: boolean; items: ListItem[] }>()
</script>

<template>
  <ol v-if="ordered" class="prose-list prose-steps">
    <li v-for="(item, itemIndex) in items" :key="itemIndex">
      <span class="step-num" aria-hidden="true">{{ itemIndex + 1 }}</span>
      <div class="step-body">
        <p class="step-title">
          <template v-for="(part, partIndex) in item.spans" :key="partIndex">
            <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
            <span v-else-if="part.kind === 'cite'" class="prose-cite">{{ part.text }}</span>
            <template v-else>{{ part.text }}</template>
          </template>
        </p>
        <p v-if="item.desc" class="step-desc">
          <template v-for="(part, partIndex) in item.desc" :key="partIndex">
            <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
            <template v-else>{{ part.text }}</template>
          </template>
        </p>
      </div>
    </li>
  </ol>

  <ul v-else class="prose-list">
    <li v-for="(item, itemIndex) in items" :key="itemIndex">
      <template v-for="(part, partIndex) in item.spans" :key="partIndex">
        <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
        <span v-else-if="part.kind === 'cite'" class="prose-cite">{{ part.text }}</span>
        <template v-else>{{ part.text }}</template>
      </template>
      <span v-if="item.desc" class="item-desc">
        <template v-for="(part, partIndex) in item.desc" :key="partIndex">
          <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
          <template v-else>{{ part.text }}</template>
        </template>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.prose-list {
  margin: 0 0 15px;
  padding-left: 1.25em;
  display: grid;
  gap: 5px;
  font-size: 15px;
  line-height: 1.85;
  color: var(--color-text);
}

.prose-list strong {
  color: var(--color-accent-ink);
  font-weight: 600;
}

.prose-list li::marker {
  color: var(--color-accent-ink);
}

.prose-cite {
  display: inline-block;
  max-width: 100%;
  margin: 0 3px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  background: var(--color-frame);
  color: var(--color-muted);
  font-size: 11.5px;
  line-height: 18px;
  vertical-align: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-desc {
  display: block;
  margin-top: 2px;
  color: var(--color-muted);
  font-size: 14px;
  line-height: 1.8;
}

/* 编号步骤块：左侧序号，标题一行，说明一段 */
.prose-steps {
  padding-left: 0;
  list-style: none;
  gap: 12px;
  margin: 16px 0 20px;
}

.prose-steps li {
  display: grid;
  grid-template-columns: 20px 1fr;
  gap: 10px;
  align-items: baseline;
}

.step-num {
  color: var(--color-muted);
  font-size: 13px;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.step-body {
  min-width: 0;
}

.step-title {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
}

.step-title strong {
  color: var(--color-text);
}

.step-desc {
  margin: 4px 0 0;
  color: var(--color-muted);
  font-size: 14px;
  line-height: 1.8;
}

@media (max-width: 720px) {
  .prose-list {
    font-size: 14.5px;
    line-height: 1.8;
  }
}
</style>

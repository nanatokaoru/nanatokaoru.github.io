<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import BackLink from '@/components/BackLink.vue'
import BackToTop from '@/components/BackToTop.vue'
import GalleryCard from '@/components/GalleryCard.vue'
import MissingNotice from '@/components/MissingNotice.vue'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { getPartMeta, isGalleryKind, isPartId, locateInChapter } from '@/data/catalog'

interface GalleryItem {
  index: number
  leftImageUrl: string
  rightImageUrl?: string
  num?: number
}

const route = useRoute()

const partParam = computed(() => String(route.params.part ?? ''))
const kindParam = computed(() => String(route.params.kind ?? ''))

const meta = computed(() => (isPartId(partParam.value) ? getPartMeta(partParam.value) : null))
const kind = computed(() => (isGalleryKind(kindParam.value) ? kindParam.value : null))

const kindLabel = computed(() => {
  if (kind.value === 'covers') return '封面图'
  if (kind.value === 'pictures') return '彩图'
  if (kind.value === 'dual') return '双页图'
  return ''
})

useDocumentTitle(
  computed(() => (meta.value && kindLabel.value ? `${meta.value.label} · ${kindLabel.value}` : null)),
)

/** 图册清单三百多 KB，只有这一页要；进来再动态 import，别让首页跟着付 */
const items = ref<GalleryItem[]>([])
const listReady = ref(false)

watch(
  [() => meta.value?.id, () => kind.value],
  async ([part, galleryKind]) => {
    if (!part || !galleryKind) {
      items.value = []
      listReady.value = false
      return
    }
    const mod = await import('@/data/gallery')
    if (meta.value?.id !== part || kind.value !== galleryKind) return
    items.value = mod.listGallery(part, galleryKind)
    listReady.value = true
  },
  { immediate: true },
)

/** 标题里的张数先按 catalog-meta 的统计显示，清单到位后两者一致 */
const itemCount = computed(() => {
  if (!meta.value || !kind.value) return 0
  return listReady.value ? items.value.length : meta.value.counts[kind.value]
})

function readTarget(item: { index: number; leftImageUrl: string; rightImageUrl?: string }) {
  const part = meta.value?.id
  const galleryKind = kind.value
  if (!part || !galleryKind) return { name: 'home' as const }
  if (galleryKind === 'dual') {
    const hit = locateInChapter(part, [item.leftImageUrl, item.rightImageUrl ?? ''])
    if (hit) {
      return {
        name: 'read' as const,
        query: { part, source: 'chapter', id: hit.id, page: String(hit.page) },
      }
    }
  }
  return {
    name: 'read' as const,
    query: { part, source: galleryKind, id: String(item.index) },
  }
}

function cardLabel(item: { index: number; leftImageUrl: string; rightImageUrl?: string }) {
  if (kind.value !== 'dual' || !meta.value) return undefined
  const hit = locateInChapter(meta.value.id, [item.leftImageUrl, item.rightImageUrl ?? ''])
  if (!hit) return `双页 ${item.index + 1}`
  return `第${hit.id}话 · 第${hit.page}页`
}
</script>

<template>
  <div>
  <MissingNotice v-if="!meta || !kind" />
  <div v-else class="page gallery-page">
    <nav class="top">
      <BackLink
        :to="{ name: 'part', params: { part: meta.id } }"
        :label="`返回${meta.label}`"
      />
      <h1 class="display-title">{{ meta.label }} · {{ kindLabel }}（{{ itemCount }}）</h1>
    </nav>

    <div class="grid" :class="{ 'grid-dual': kind === 'dual' }">
      <GalleryCard
        v-for="item in items"
        :key="`${meta.id}-${kind}-${item.index}`"
        :left-image-url="item.leftImageUrl"
        :right-image-url="item.rightImageUrl"
        :label="cardLabel(item)"
        :to="readTarget(item)"
      />
    </div>
    <div v-if="!listReady" class="list-loading muted">清单加载中…</div>
    <BackToTop />
  </div>
  </div>
</template>

<style scoped>
.top {
  margin-bottom: 24px;
}

.back-link {
  margin-bottom: 8px;
}

h1 {
  font-size: 26px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 16px;
}

.grid-dual {
  grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
}

.list-loading {
  padding: 40px 0;
  font-size: 13.5px;
  text-align: center;
}

@media (max-width: 700px) {
  .grid-dual {
    grid-template-columns: 1fr;
  }
}
</style>


<script setup lang="ts">
import { computed } from 'vue'
import ProseList from './ProseList.vue'
import { parseInline, parseProse } from './prose'

/** 轻量 Markdown 渲染器；语法与解析逻辑见 ./prose.ts */
const props = defineProps<{ text: string }>()

const blocks = computed(() => parseProse(props.text))
</script>

<template>
  <div class="prose">
    <template v-for="(block, index) in blocks" :key="index">
      <h3
        v-if="block.kind === 'heading' && block.level === 2"
        :id="block.id"
        class="prose-h2 display-title"
      >
        {{ block.text }}
      </h3>
      <h4 v-else-if="block.kind === 'heading' && block.level === 3" :id="block.id" class="prose-h3">
        {{ block.text }}
      </h4>
      <h5 v-else-if="block.kind === 'heading'" :id="block.id" class="prose-h4">
        {{ block.text }}
      </h5>

      <p
        v-else-if="block.kind === 'paragraph'"
        class="prose-p"
        :class="{
          'prose-back':
            block.spans.length === 1 &&
            block.spans[0].kind === 'link' &&
            block.spans[0].href.startsWith('#'),
        }"
      >
        <template v-for="(part, partIndex) in block.spans" :key="partIndex">
          <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
          <span v-else-if="part.kind === 'cite'" class="prose-cite">{{ part.text }}</span>
          <a
            v-else-if="part.kind === 'link'"
            class="prose-link"
            :href="part.href"
            :target="part.href.startsWith('#') ? undefined : '_blank'"
            :rel="part.href.startsWith('#') ? undefined : 'noopener noreferrer'"
            >{{ part.text }}</a
          >
          <template v-else>{{ part.text }}</template>
        </template>
      </p>

      <p v-else-if="block.kind === 'note'" class="prose-note">
        <template v-for="(part, partIndex) in block.spans" :key="partIndex">
          <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
          <span v-else-if="part.kind === 'cite'" class="prose-cite">{{ part.text }}</span>
          <a
            v-else-if="part.kind === 'link'"
            class="prose-link"
            :href="part.href"
            :target="part.href.startsWith('#') ? undefined : '_blank'"
            :rel="part.href.startsWith('#') ? undefined : 'noopener noreferrer'"
            >{{ part.text }}</a
          >
          <template v-else>{{ part.text }}</template>
        </template>
      </p>

      <!-- 原文里的边框面板：分层、流程一类内容，层与层之间用向下箭头连接 -->
      <div v-else-if="block.kind === 'panel'" class="prose-panel">
        <template v-for="(group, groupIndex) in block.groups" :key="groupIndex">
          <div v-if="groupIndex > 0" class="panel-arrow" aria-hidden="true">↓</div>
          <div class="panel-seg">
            <template v-for="(inner, innerIndex) in group" :key="innerIndex">
              <p v-if="inner.kind === 'paragraph'" :class="innerIndex === 0 ? 'panel-title' : 'panel-line'">
                <template v-for="(part, partIndex) in inner.spans" :key="partIndex">
                  <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
                  <span v-else-if="part.kind === 'cite'" class="prose-cite">{{ part.text }}</span>
                  <a
                    v-else-if="part.kind === 'link'"
                    class="prose-link"
                    :href="part.href"
                    target="_blank"
                    rel="noopener noreferrer"
                    >{{ part.text }}</a
                  >
                  <template v-else>{{ part.text }}</template>
                </template>
              </p>
              <ProseList
                v-else-if="inner.kind === 'list'"
                :ordered="inner.ordered"
                :items="inner.items"
                class="panel-list"
              />
            </template>
          </div>
        </template>
      </div>

      <!-- 原页的人物／作品资料栏：左侧小图＋右侧文字，标签＋彩色人名抬头 -->
      <div
        v-else-if="block.kind === 'profile'"
        class="prose-profile"
        :class="block.variant === 'plain' ? 'is-plain' : 'is-framed'"
      >
        <div
          v-for="(seg, segIndex) in block.segments"
          :key="segIndex"
          class="profile-seg"
          :class="{ 'is-first': segIndex === 0 }"
        >
          <p v-if="seg.label || seg.name" class="profile-head">
            <span v-if="seg.label" class="profile-label">{{ seg.label }}</span>
            <span v-if="seg.name" class="profile-name">{{ seg.name }}</span>
          </p>
          <div class="profile-body">
            <img
              v-if="seg.image"
              class="profile-img"
              :src="seg.image"
              :alt="seg.name || seg.label || ''"
              :style="seg.width ? { width: seg.width + 'px' } : undefined"
              loading="lazy"
            />
            <div class="profile-text">
              <p v-for="(para, paraIndex) in seg.paragraphs" :key="paraIndex">
                <template v-for="(part, partIndex) in parseInline(para)" :key="partIndex">
                  <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
                  <span v-else-if="part.kind === 'cite'" class="prose-cite">{{ part.text }}</span>
                  <a
                    v-else-if="part.kind === 'link'"
                    class="prose-link"
                    :href="part.href"
                    :target="part.href.startsWith('#') ? undefined : '_blank'"
                    :rel="part.href.startsWith('#') ? undefined : 'noopener noreferrer'"
                    >{{ part.text }}</a
                  >
                  <template v-else>{{ part.text }}</template>
                </template>
              </p>
            </div>
          </div>
        </div>
      </div>

      <ProseList
        v-else-if="block.kind === 'list'"
        :ordered="block.ordered"
        :items="block.items"
      />

      <figure
        v-else-if="block.kind === 'figure'"
        class="prose-figure"
        :style="block.width ? { maxWidth: block.width + 'px' } : undefined"
      >
        <img :src="block.src" :alt="block.caption" loading="lazy" />
        <figcaption v-if="block.caption">{{ block.caption }}</figcaption>
      </figure>

      <div v-else-if="block.kind === 'table'" class="prose-table-wrap">
        <table class="prose-table">
          <thead>
            <tr>
              <th v-for="(cell, cellIndex) in block.header" :key="cellIndex">{{ cell }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex">
              <td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<style scoped>
.prose {
  font-size: 15px;
  line-height: 1.85;
  color: var(--color-text);
}

/* 一级小标题：左边一条粉线做分段，和站内 .section-title 的字形一致 */
.prose-h2 {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.45;
  margin: 38px 0 12px;
  padding-left: 12px;
  border-left: 3px solid var(--color-accent);
  /* 不用 balance：宽屏够一行，窄屏要先把第一行排满，避免长标题被「均衡」成两行 */
  text-wrap: pretty;
  /* 中文按词组断行，优先在标点/词组边界折行，而不是把词切成两半 */
  word-break: auto-phrase;
}

.prose-h2:first-child {
  margin-top: 0;
}

/* 目录锚点跳转时给标题留出上边距，不要贴到视口顶部 */
.prose-h2,
.prose-h3,
.prose-h4 {
  scroll-margin-top: 18px;
}

/* 二级小标题：同字体系，比正文重一档 */
.prose-h3 {
  font-family: var(--font-display);
  font-size: 16.5px;
  font-weight: 700;
  line-height: 1.5;
  margin: 26px 0 8px;
  color: var(--color-text);
  text-wrap: pretty;
}

/* 三级小标题：当成文内标签，弱化处理 */
.prose-h4 {
  font-size: 13px;
  letter-spacing: 0.04em;
  margin: 20px 0 6px;
  color: var(--color-muted);
}

.prose-p {
  margin: 0 0 13px;
}

.prose-h2 + .prose-p,
.prose-h3 + .prose-p,
.prose-h4 + .prose-p {
  margin-top: 0;
}

.prose-p strong {
  color: var(--color-accent-ink);
  font-weight: 600;
}

/* 原文的 ※ 脚注：小字说明，和被注段落贴在一起 */
.prose-note {
  margin: -6px 0 16px;
  padding-left: 10px;
  border-left: 2px solid var(--color-frame);
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--color-muted);
}

.prose-note strong {
  color: var(--color-muted);
  font-weight: 600;
}

/* 原文每节末尾的「インデックスへ▲」：回到访谈目录（靠左，避开右下看板娘） */
.prose-back {
  margin: 6px 0 26px;
  font-size: 12.5px;
}

/* 原文行尾的书店来源小标，做成浅色胶囊 */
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

.prose-link {
  color: var(--color-accent-ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* 边框面板 */
.prose-panel {
  margin: 18px 0 22px;
  padding: 18px 20px 16px;
  border: 1px solid #f0dfe6;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: 0 2px 10px rgba(59, 42, 51, 0.04);
}

.panel-arrow {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  margin: 12px auto;
  border: 1px solid #eddfe5;
  border-radius: var(--radius-sm);
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1;
}

.panel-title {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
  font-weight: 600;
  color: var(--color-text);
}

.panel-title strong {
  color: var(--color-text);
  font-weight: 600;
}

.panel-line {
  margin: 4px 0 0;
  font-size: 14px;
  line-height: 1.8;
  color: var(--color-text);
}

/* 面板里独占一行的加粗短句，当成小标签排，和前一条留出呼吸 */
.panel-line > strong:only-child {
  display: block;
  margin-top: 8px;
  color: var(--color-text);
}

.panel-list {
  margin-top: 8px;
}

/* 原文插在问答之间的配图：按原比例居中，图注压在下方 */
.prose-figure {
  margin: 20px auto 24px;
  max-width: 560px;
  text-align: center;
}

.prose-figure img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--radius-lg);
  box-shadow: 0 4px 18px rgba(59, 42, 51, 0.1);
}

.prose-figure figcaption {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-muted);
}

/* 原页 prf_box：外框＋小图靠左、文字靠右；标签小字在前，姓名大号强调色在后 */
.prose-profile {
  margin: 20px 0 24px;
  padding: 12px 14px 6px;
  border: 2px solid var(--color-accent);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.prose-profile.is-plain {
  padding: 0;
  border: none;
  border-radius: 0;
  background: transparent;
}

.profile-seg {
  padding-bottom: 8px;
}

.profile-seg + .profile-seg {
  margin-top: 10px;
  padding-top: 12px;
  border-top: 1px dashed var(--color-frame);
}

.profile-head {
  margin: 0 0 8px;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 10px;
}

.profile-label {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--color-text);
}

.profile-name {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--color-accent-ink);
}

.profile-body {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.profile-img {
  flex: none;
  width: 120px;
  height: auto;
  border-radius: var(--radius-sm);
  box-shadow: 0 2px 10px rgba(59, 42, 51, 0.08);
}

.profile-text {
  flex: 1;
  min-width: 0;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--color-text);
}

.profile-text p {
  margin: 0 0 8px;
}

.profile-text p:last-child {
  margin-bottom: 0;
}

.profile-text strong {
  color: var(--color-accent-ink);
  font-weight: 600;
}

@media (max-width: 720px) {
  .prose-profile {
    padding: 10px 12px 4px;
  }

  .profile-name {
    font-size: 17px;
  }

  .profile-img {
    width: 88px;
  }

  .profile-text {
    font-size: 13px;
  }
}

.prose-table-wrap {
  margin: 16px 0 22px;
  overflow-x: auto;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.prose-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
  line-height: 1.7;
}

.prose-table th,
.prose-table td {
  padding: 10px 14px;
  text-align: left;
  border-bottom: 1px solid var(--color-frame);
  vertical-align: top;
}

.prose-table th {
  background: var(--color-frame);
  color: var(--color-muted);
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.prose-table tr:last-child td {
  border-bottom: none;
}

@media (max-width: 720px) {
  .prose {
    font-size: 14.5px;
    line-height: 1.8;
  }

  .prose-h2 {
    font-size: 17px;
    margin-top: 30px;
    padding-left: 10px;
    /* 中文按词组断行，避免长标题在词中间被切开（如「世界/观」） */
    word-break: auto-phrase;
  }

  .prose-h3 {
    font-size: 16px;
    margin-top: 22px;
  }

  .prose-panel {
    padding: 16px 14px 14px;
  }

  .prose-table {
    font-size: 13px;
  }

  .prose-table th,
  .prose-table td {
    padding: 8px 10px;
  }
}
</style>



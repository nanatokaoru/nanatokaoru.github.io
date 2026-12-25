import { ref, watch } from 'vue'

export type ReaderDirection = 'rtl' | 'ltr'
export type ReaderEdition = 'ja' | 'zh'
export type DualSnapMode = 'spread' | 'page'
export type ReaderLayout = 'paged' | 'vertical'

export type NovelTextSize = 'sm' | 'md' | 'lg' | 'xl'
export type NovelMeasure = 'narrow' | 'normal' | 'wide'
export type NovelIndent = 'indent' | 'flush'

const DIRECTION_KEY = 'nanatokaoru.reader.direction'
const EDITION_KEY = 'nanatokaoru.reader.edition'
const DUAL_SNAP_KEY = 'nanatokaoru.reader.dualSnap'
const LAYOUT_KEY = 'nanatokaoru.reader.layout'
const TEXT_SIZE_KEY = 'nanatokaoru.reader.textSize'
const MEASURE_KEY = 'nanatokaoru.reader.measure'
const INDENT_KEY = 'nanatokaoru.reader.indent'

function readDirection(): ReaderDirection {
  const v = localStorage.getItem(DIRECTION_KEY)
  return v === 'ltr' || v === 'rtl' ? v : 'rtl'
}

function readEdition(): ReaderEdition {
  return localStorage.getItem(EDITION_KEY) === 'zh' ? 'zh' : 'ja'
}

function readDualSnap(): DualSnapMode {
  const v = localStorage.getItem(DUAL_SNAP_KEY)
  return v === 'page' || v === 'spread' ? v : 'spread'
}

function readTextSize(): NovelTextSize {
  const v = localStorage.getItem(TEXT_SIZE_KEY)
  return v === 'sm' || v === 'lg' || v === 'xl' ? v : 'md'
}

function readMeasure(): NovelMeasure {
  const v = localStorage.getItem(MEASURE_KEY)
  return v === 'narrow' || v === 'wide' ? v : 'normal'
}

function readIndent(): NovelIndent {
  return localStorage.getItem(INDENT_KEY) === 'flush' ? 'flush' : 'indent'
}

function readLayout(): ReaderLayout {
  try {
    const v = localStorage.getItem(LAYOUT_KEY)
    return v === 'vertical' || v === 'paged' ? v : 'paged'
  } catch {
    // 隐私模式 / 存储被禁用时退回默认翻页
    return 'paged'
  }
}

function writeLayout(v: ReaderLayout) {
  try {
    localStorage.setItem(LAYOUT_KEY, v)
  } catch {
    /* 写不进去不影响本次会话内的选择 */
  }
}

/** 正文字号：桌面 / 窄屏两套像素值，窄屏比桌面小 1px 以保持原有观感 */
export const TEXT_SIZE_PX: Record<NovelTextSize, { desk: number; narrow: number }> = {
  sm: { desk: 16, narrow: 15 },
  md: { desk: 17.5, narrow: 16.5 },
  lg: { desk: 19.5, narrow: 18.5 },
  xl: { desk: 21.5, narrow: 20.5 },
}

/** 正文纸面宽度上限 */
export const MEASURE_PX: Record<NovelMeasure, number> = {
  narrow: 600,
  normal: 720,
  wide: 820,
}

export function useReaderPrefs() {
  const direction = ref<ReaderDirection>(readDirection())
  const edition = ref<ReaderEdition>(readEdition())
  const dualSnap = ref<DualSnapMode>(readDualSnap())
  const textSize = ref<NovelTextSize>(readTextSize())
  const measure = ref<NovelMeasure>(readMeasure())
  const indent = ref<NovelIndent>(readIndent())
  const layout = ref<ReaderLayout>(readLayout())

  watch(
    direction,
    (v) => localStorage.setItem(DIRECTION_KEY, v),
    { flush: 'sync' },
  )
  watch(
    edition,
    (v) => localStorage.setItem(EDITION_KEY, v),
    { flush: 'sync' },
  )
  watch(
    dualSnap,
    (v) => localStorage.setItem(DUAL_SNAP_KEY, v),
    { flush: 'sync' },
  )
  watch(
    textSize,
    (v) => localStorage.setItem(TEXT_SIZE_KEY, v),
    { flush: 'sync' },
  )
  watch(
    measure,
    (v) => localStorage.setItem(MEASURE_KEY, v),
    { flush: 'sync' },
  )
  watch(
    indent,
    (v) => localStorage.setItem(INDENT_KEY, v),
    { flush: 'sync' },
  )
  watch(layout, (v) => writeLayout(v), { flush: 'sync' })

  function toggleDirection() {
    direction.value = direction.value === 'rtl' ? 'ltr' : 'rtl'
  }

  function setDirection(next: ReaderDirection) {
    direction.value = next
  }

  function setEdition(next: ReaderEdition) {
    edition.value = next
  }

  function toggleDualSnap() {
    dualSnap.value = dualSnap.value === 'spread' ? 'page' : 'spread'
  }

  function setDualSnap(next: DualSnapMode) {
    dualSnap.value = next
  }

  function setTextSize(next: NovelTextSize) {
    textSize.value = next
  }

  function setMeasure(next: NovelMeasure) {
    measure.value = next
  }

  function setIndent(next: NovelIndent) {
    indent.value = next
  }

  function setLayout(next: ReaderLayout) {
    layout.value = next
  }

  return {
    direction,
    edition,
    dualSnap,
    textSize,
    measure,
    indent,
    layout,
    toggleDirection,
    setDirection,
    setEdition,
    toggleDualSnap,
    setDualSnap,
    setTextSize,
    setMeasure,
    setIndent,
    setLayout,
  }
}

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import BackLink from '@/components/BackLink.vue'
import PortraitCrop from '@/components/PortraitCrop.vue'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import {
  WORLD_CHARACTERS,
  WORLD_GROUPS,
  WORLD_MAP,
  WORLD_PLACES,
  WORLD_RELATIONS,
  type CharacterSheet,
  type ProfileField,
  type WorldCharacter,
} from '@/data/world'
import { normalizeWorldCast, type WorldCastFile } from '@/data/worldCast'

useDocumentTitle('编辑世界观')

type Tab = 'profile' | 'graph' | 'map'

const draft = ref<WorldCastFile>(
  normalizeWorldCast({
    characters: WORLD_CHARACTERS,
    relations: WORLD_RELATIONS,
    places: WORLD_PLACES,
    map: WORLD_MAP,
    groups: WORLD_GROUPS,
  }),
)
const saved = ref(JSON.stringify(draft.value))
const placeKey = 'world-edit-place'
const place = readPlace()
const tab = ref<Tab>(place?.tab ?? 'profile')
const selectedId = ref(
  place?.selectedId && draft.value.characters.some((character) => character.id === place.selectedId)
    ? place.selectedId
    : (draft.value.characters[0]?.id ?? ''),
)
const saving = ref(false)
const message = ref('')
const messageOk = ref(false)

type ImageChange = { kind: 'file'; file: File; preview: string } | { kind: 'clear' }
type SheetFilePending = { file: File; preview: string }

const sheetFilePending = ref<Record<string, Record<number, SheetFilePending>>>({})
const sheetSrcRemoved = ref<Record<string, string[]>>({})
const portraitChanges = ref<Record<string, ImageChange>>({})
const cropping = ref<{ id: string; file: File } | null>(null)
const mapChange = ref<{ file: File; preview: string } | null>(null)
const dirty = computed(
  () =>
    mapChange.value !== null ||
    Object.values(sheetFilePending.value).some((rows) => Object.keys(rows).length > 0) ||
    Object.values(sheetSrcRemoved.value).some((srcs) => srcs.length > 0) ||
    Object.keys(portraitChanges.value).length > 0 ||
    JSON.stringify(draft.value) !== saved.value,
)
const mapPreview = computed(() => mapChange.value?.preview || draft.value.map)
const current = computed(
  () => draft.value.characters.find((c) => c.id === selectedId.value) ?? null,
)
const portraitPreview = computed(() => {
  const character = current.value
  if (!character) return ''
  const change = portraitChanges.value[character.id]
  if (change?.kind === 'file') return change.preview
  if (change?.kind === 'clear') return ''
  return character.portrait || ''
})

function sheetPreviewAt(index: number) {
  const character = current.value
  if (!character) return ''
  const pending = sheetFilePending.value[character.id]?.[index]
  if (pending) return pending.preview
  return character.sheets?.[index]?.src || ''
}

function markSheetSrcRemoved(id: string, src: string) {
  if (!src) return
  const existing = sheetSrcRemoved.value[id] || []
  if (existing.includes(src)) return
  sheetSrcRemoved.value = { ...sheetSrcRemoved.value, [id]: [...existing, src] }
}

function setSheetPending(id: string, index: number, pending: SheetFilePending | null) {
  const rows = { ...(sheetFilePending.value[id] || {}) }
  const previous = rows[index]
  if (previous) URL.revokeObjectURL(previous.preview)
  if (pending) rows[index] = pending
  else delete rows[index]
  sheetFilePending.value = { ...sheetFilePending.value, [id]: rows }
}

function reindexSheetPending(id: string, from: number, to: number) {
  const rows = { ...(sheetFilePending.value[id] || {}) }
  const moving = rows[from]
  delete rows[from]
  if (from < to) {
    for (let i = from; i < to; i++) {
      if (rows[i + 1]) rows[i] = rows[i + 1]
      else delete rows[i]
    }
  } else {
    for (let i = from; i > to; i--) {
      if (rows[i - 1]) rows[i] = rows[i - 1]
      else delete rows[i]
    }
  }
  if (moving) rows[to] = moving
  else delete rows[to]
  sheetFilePending.value = { ...sheetFilePending.value, [id]: rows }
}

function addSheet() {
  const character = current.value
  if (!character) return
  if (!character.sheets) character.sheets = []
  character.sheets.push({ label: '', src: '' })
}

function onSheetAt(index: number, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const character = current.value
  if (!file || !character?.sheets?.[index]) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    fail('角色视图只支持 png、jpg、webp')
    return
  }
  if (file.size > 8 * 1024 * 1024) {
    fail('角色视图不能超过 8MB')
    return
  }
  const row = character.sheets[index]
  if (row.src) markSheetSrcRemoved(character.id, row.src)
  row.src = ''
  setSheetPending(character.id, index, { file, preview: URL.createObjectURL(file) })
  message.value = ''
}

function removeSheet(index: number) {
  const character = current.value
  if (!character?.sheets) return
  const row = character.sheets[index]
  if (!row) return
  if (row.src) markSheetSrcRemoved(character.id, row.src)
  setSheetPending(character.id, index, null)
  character.sheets.splice(index, 1)
  const rows = sheetFilePending.value[character.id]
  if (rows) {
    const next: Record<number, SheetFilePending> = {}
    for (const [key, value] of Object.entries(rows)) {
      const i = Number(key)
      if (i < index) next[i] = value
      else if (i > index) next[i - 1] = value
    }
    sheetFilePending.value = { ...sheetFilePending.value, [character.id]: next }
  }
}

function moveSheet(index: number, step: -1 | 1) {
  const character = current.value
  const list = character?.sheets
  if (!character || !list) return
  const target = index + step
  if (target < 0 || target >= list.length) return
  const [row] = list.splice(index, 1)
  if (row) list.splice(target, 0, row)
  reindexSheetPending(character.id, index, target)
}

watch(selectedId, () => {
  cropping.value = null
})

const adding = ref(false)
const newId = ref('')
const newName = ref('')
const newGroup = ref(draft.value.groups[0] ?? '学生')
const addError = ref('')

const BLANK = '档案未写'

function addGroup() {
  draft.value.groups.push('新分组')
}

function onGroupRename(index: number, event: Event) {
  renameGroup(index, (event.target as HTMLInputElement).value)
}

function renameGroup(index: number, name: string) {
  const previous = draft.value.groups[index]
  if (previous == null) return
  const next = name.trim()
  if (!next || next === previous) {
    draft.value.groups[index] = previous
    return
  }
  if (draft.value.groups.some((group, i) => i !== index && group === next)) {
    fail('分组名字重复了')
    draft.value.groups[index] = previous
    return
  }
  draft.value.groups[index] = next
  for (const character of draft.value.characters) {
    if (character.group === previous) character.group = next
  }
}

function removeGroup(index: number) {
  const name = draft.value.groups[index]
  if (name == null) return
  if (draft.value.characters.some((character) => character.group === name)) {
    fail('还有角色在这个分组')
    return
  }
  draft.value.groups.splice(index, 1)
  message.value = ''
}

function moveGroup(index: number, step: -1 | 1) {
  const list = draft.value.groups
  const target = index + step
  if (target < 0 || target >= list.length) return
  const [group] = list.splice(index, 1)
  if (group) list.splice(target, 0, group)
}

function blankCharacter(id: string, name: string, group: string): WorldCharacter {
  return {
    id,
    name,
    group,
    line: '',
    basics: [
      { label: '全名', value: name },
      { label: '年龄', value: BLANK },
      { label: '身高', value: BLANK },
      { label: '体重', value: BLANK },
      { label: '三围', value: BLANK },
      { label: '外貌', value: BLANK },
      { label: '身份', value: BLANK },
    ],
    personality: [{ label: '性格特质', value: BLANK }],
    background: '',
    motives: [{ label: '动机与目标', value: BLANK }],
    abilities: [{ label: '能力与弱点', value: BLANK }],
    relations: [],
  }
}

const namingArea = ref<Record<number, true>>({})
const areaNames = computed(() => {
  const names: string[] = []
  for (const place of draft.value.places) {
    const area = place.area.trim()
    if (area && !names.includes(area)) names.push(area)
  }
  return names
})

function addPlace() {
  draft.value.places.push({ name: '', area: '东京', note: '' })
  tab.value = 'map'
}

function onAreaPick(index: number, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value === '__new__') {
    namingArea.value = { ...namingArea.value, [index]: true }
    draft.value.places[index].area = ''
    void nextTick(() => document.querySelector<HTMLInputElement>(`[data-new-area="${index}"]`)?.focus())
    return
  }
  const next = { ...namingArea.value }
  delete next[index]
  namingArea.value = next
  draft.value.places[index].area = value
}

function finishArea(index: number) {
  const place = draft.value.places[index]
  if (!place) return
  place.area = place.area.trim()
  if (!place.area) return
  const next = { ...namingArea.value }
  delete next[index]
  namingArea.value = next
}

function removePlace(index: number) {
  namingArea.value = {}
  draft.value.places.splice(index, 1)
}

function movePlace(index: number, step: -1 | 1) {
  namingArea.value = {}
  const list = draft.value.places
  const target = index + step
  if (target < 0 || target >= list.length) return
  const [place] = list.splice(index, 1)
  if (place) list.splice(target, 0, place)
}

function onMap(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    fail('地图只支持 png、jpg、webp')
    return
  }
  if (file.size > 8 * 1024 * 1024) {
    fail('地图不能超过 8MB')
    return
  }
  if (mapChange.value) URL.revokeObjectURL(mapChange.value.preview)
  mapChange.value = { file, preview: URL.createObjectURL(file) }
  message.value = ''
}

function moveCharacter(step: -1 | 1) {
  const list = draft.value.characters
  const index = list.findIndex((character) => character.id === selectedId.value)
  const target = index + step
  if (index < 0 || target < 0 || target >= list.length) return
  const [character] = list.splice(index, 1)
  if (character) list.splice(target, 0, character)
}

function startAdd() {
  adding.value = true
  addError.value = ''
  tab.value = 'profile'
}

function cancelAdd() {
  adding.value = false
  addError.value = ''
}

function createCharacter() {
  const id = newId.value.trim()
  const name = newName.value.trim()
  if (!/^[a-z][a-z0-9-]*$/.test(id)) {
    addError.value = '编号要用小写英文开头，后面只能是小写英文、数字或短横线'
    return
  }
  if (draft.value.characters.some((character) => character.id === id)) {
    addError.value = '这个编号已经有了'
    return
  }
  if (!name) {
    addError.value = '请填写名字'
    return
  }
  draft.value.characters.push(blankCharacter(id, name, newGroup.value))
  selectedId.value = id
  newId.value = ''
  newName.value = ''
  newGroup.value = draft.value.groups[0] ?? '学生'
  adding.value = false
  addError.value = ''
  message.value = ''
}

const sections: { key: 'basics' | 'personality' | 'motives' | 'abilities'; title: string }[] = [
  { key: 'basics', title: '基本信息' },
  { key: 'personality', title: '性格特质' },
  { key: 'motives', title: '动机与目标' },
  { key: 'abilities', title: '能力与弱点' },
]

function others(id: string) {
  return draft.value.characters.filter((c) => c.id !== id)
}

function addField(list: ProfileField[]) {
  list.push({ label: '', value: '' })
}

function addRelation(character: WorldCharacter) {
  const target = others(character.id)[0]
  if (!target) return
  character.relations.push({ targetId: target.id, text: '' })
}

function addEdge() {
  const [from, to] = draft.value.characters
  if (!from || !to) return
  draft.value.relations.push({ from: from.id, to: to.id, label: '' })
}

function fail(text: string) {
  messageOk.value = false
  message.value = text
}

function onPortrait(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const character = current.value
  if (!file || !character) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    fail('卡片图片只支持 png、jpg、webp')
    return
  }
  if (file.size > 8 * 1024 * 1024) {
    fail('卡片图片不能超过 8MB')
    return
  }
  cropping.value = { id: character.id, file }
  message.value = ''
}

function applyPortrait(file: File) {
  const id = cropping.value?.id
  cropping.value = null
  if (!id) return
  const previous = portraitChanges.value[id]
  if (previous?.kind === 'file') URL.revokeObjectURL(previous.preview)
  portraitChanges.value = {
    ...portraitChanges.value,
    [id]: { kind: 'file', file, preview: URL.createObjectURL(file) },
  }
}

function clearPortrait() {
  const character = current.value
  if (!character) return
  const previous = portraitChanges.value[character.id]
  if (previous?.kind === 'file') URL.revokeObjectURL(previous.preview)
  if (!character.portrait && !previous) return
  portraitChanges.value = { ...portraitChanges.value, [character.id]: { kind: 'clear' } }
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

async function saveMap() {
  const change = mapChange.value
  if (!change) return
  const response = await fetch('/__config/world-map', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ data: await fileToBase64(change.file) }),
  })
  const payload = (await response.json().catch(() => null)) as {
    ok?: boolean
    error?: string
    map?: string
  } | null
  if (!response.ok || !payload?.ok || !payload.map)
    throw new Error(payload?.error || '地图保存失败')
  draft.value.map = payload.map
  URL.revokeObjectURL(change.preview)
  mapChange.value = null
}

async function savePortraits() {
  for (const [id, change] of Object.entries(portraitChanges.value)) {
    const character = draft.value.characters.find((item) => item.id === id)
    if (!character) continue
    const response = await fetch('/__config/world-portrait', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(
        change.kind === 'clear'
          ? { id, remove: true }
          : { id, data: await fileToBase64(change.file) },
      ),
    })
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean
      error?: string
      portrait?: string
    } | null
    if (!response.ok || !payload?.ok) throw new Error(payload?.error || '卡片图片保存失败')
    if (change.kind === 'clear') delete character.portrait
    else if (payload.portrait) character.portrait = payload.portrait
    if (change.kind === 'file') URL.revokeObjectURL(change.preview)
  }
  portraitChanges.value = {}
}

async function saveSheets() {
  for (const character of draft.value.characters) {
    const id = character.id
    const pending = sheetFilePending.value[id] || {}
    const removed = sheetSrcRemoved.value[id] || []
    const rows = character.sheets ? [...character.sheets] : []
    const nextSheets: CharacterSheet[] = []

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index]
      const fileChange = pending[index]
      if (fileChange) {
        const response = await fetch('/__config/world-sheet', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id,
            slot: index,
            data: await fileToBase64(fileChange.file),
          }),
        })
        const payload = (await response.json().catch(() => null)) as {
          ok?: boolean
          error?: string
          sheet?: string
        } | null
        if (!response.ok || !payload?.ok || !payload.sheet) {
          throw new Error(payload?.error || '角色视图保存失败')
        }
        nextSheets.push({ label: row.label, src: payload.sheet })
        URL.revokeObjectURL(fileChange.preview)
      } else if (row.src) {
        nextSheets.push({ label: row.label, src: row.src })
      } else {
        throw new Error(`${character.name} 有一套视图还没选图`)
      }
    }

    const kept = new Set(nextSheets.map((sheet) => sheet.src))
    for (const src of removed) {
      if (kept.has(src)) continue
      const fileName = src.replace(/^\/characters\//, '')
      const response = await fetch('/__config/world-sheet', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, remove: true, fileName }),
      })
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean
        error?: string
      } | null
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || '角色视图删除失败')
    }

    if (nextSheets.length) character.sheets = nextSheets
    else delete character.sheets
  }
  sheetFilePending.value = {}
  sheetSrcRemoved.value = {}
}

function readPlace(): { tab: Tab; selectedId: string; scrollY: number } | null {
  const raw = sessionStorage.getItem(placeKey)
  if (!raw) return null
  sessionStorage.removeItem(placeKey)
  try {
    const stored = JSON.parse(raw) as { tab?: string; selectedId?: string; scrollY?: number }
    if (stored.tab !== 'profile' && stored.tab !== 'graph' && stored.tab !== 'map') return null
    return {
      tab: stored.tab,
      selectedId: typeof stored.selectedId === 'string' ? stored.selectedId : '',
      scrollY: typeof stored.scrollY === 'number' ? stored.scrollY : 0,
    }
  } catch {
    return null
  }
}

function rememberPlace() {
  sessionStorage.setItem(
    placeKey,
    JSON.stringify({ tab: tab.value, selectedId: selectedId.value, scrollY: window.scrollY }),
  )
}

let unloading = false

function confirmLeave() {
  return !dirty.value || window.confirm('还有没保存的修改，要离开吗？')
}

function onLeave(event: BeforeUnloadEvent) {
  if (!dirty.value) return
  event.preventDefault()
}

onBeforeRouteLeave(() => confirmLeave())
onMounted(() => {
  window.addEventListener('beforeunload', onLeave)
  window.addEventListener('pagehide', () => {
    unloading = true
  })
  if (!place) return
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  const top = place.scrollY
  requestAnimationFrame(() => window.scrollTo(0, top))
})
onUnmounted(() => {
  window.removeEventListener('beforeunload', onLeave)
  for (const rows of Object.values(sheetFilePending.value)) {
    for (const change of Object.values(rows)) URL.revokeObjectURL(change.preview)
  }
  for (const change of Object.values(portraitChanges.value)) {
    if (change.kind === 'file') URL.revokeObjectURL(change.preview)
  }
  if (mapChange.value) URL.revokeObjectURL(mapChange.value.preview)
})

async function save() {
  saving.value = true
  message.value = ''
  try {
    await savePortraits()
    await saveSheets()
    await saveMap()
    rememberPlace()
    const response = await fetch('/__config/world', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(draft.value),
    })
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean
      error?: string
    } | null
    if (!response.ok || !payload?.ok) {
      if (!unloading) sessionStorage.removeItem(placeKey)
      messageOk.value = false
      message.value = payload?.error || '保存失败。请用本地 npm run dev 打开这个页面。'
      return
    }
    saved.value = JSON.stringify(draft.value)
    message.value = ''
    window.setTimeout(() => {
      if (!unloading) sessionStorage.removeItem(placeKey)
    }, 2000)
  } catch (error) {
    if (!unloading) sessionStorage.removeItem(placeKey)
    messageOk.value = false
    message.value =
      error instanceof Error ? error.message : '保存失败。请用本地 npm run dev 打开这个页面。'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="page edit-page">
    <BackLink :to="{ name: 'world' }" label="返回世界观" />
    <h1 class="display-title">编辑世界观</h1>
    <p class="lead muted">
      改完保存，会写回本地文件，世界观页刷新后就是新内容。角色编号在新增时确定，之后不能改。
    </p>

    <div class="tabs" role="tablist" aria-label="编辑内容">
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'profile'"
        :class="{ active: tab === 'profile' }"
        @click="tab = 'profile'"
      >
        角色详情
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'graph'"
        :class="{ active: tab === 'graph' }"
        @click="tab = 'graph'"
      >
        关系图
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'map'"
        :class="{ active: tab === 'map' }"
        @click="tab = 'map'"
      >
        地图
      </button>
    </div>

    <div v-if="tab === 'profile'" class="workspace">
      <div class="roster-column">
        <section class="groups-panel">
          <div class="block-head">
            <h2>分组</h2>
            <button type="button" class="text-btn" @click="addGroup">新增分组</button>
          </div>
          <p class="hint muted roster-hint">改名会同步角色；还有人在用的分组不能删。</p>
          <div
            v-for="(group, index) in draft.groups"
            :key="index"
            class="group-edit-row"
          >
            <input
              :value="group"
              type="text"
              maxlength="20"
              aria-label="分组名"
              @change="onGroupRename(index, $event)"
            />
            <span class="nudge">
              <button
                type="button"
                class="text-btn"
                :disabled="index === 0"
                @click="moveGroup(index, -1)"
              >
                上移
              </button>
              <button
                type="button"
                class="text-btn"
                :disabled="index === draft.groups.length - 1"
                @click="moveGroup(index, 1)"
              >
                下移
              </button>
              <button type="button" class="text-btn" @click="removeGroup(index)">删除</button>
            </span>
          </div>
        </section>
        <button type="button" class="text-btn add-character" @click="startAdd">新增角色</button>
        <p class="hint muted roster-hint">上移、下移会改变世界观里同一分组的先后。</p>
        <nav class="roster" aria-label="角色">
          <div
            v-for="(character, index) in draft.characters"
            :key="character.id"
            class="roster-row"
            :class="{ active: character.id === selectedId }"
          >
            <button
              type="button"
              class="roster-name"
              :aria-current="character.id === selectedId ? 'true' : undefined"
              @click="selectedId = character.id"
            >
              <span>{{ character.name }}</span>
              <span class="roster-group muted">{{ character.group }}</span>
            </button>
            <span v-if="character.id === selectedId" class="nudge">
              <button
                type="button"
                class="text-btn"
                :disabled="index === 0"
                @click="moveCharacter(-1)"
              >
                上移
              </button>
              <button
                type="button"
                class="text-btn"
                :disabled="index === draft.characters.length - 1"
                @click="moveCharacter(1)"
              >
                下移
              </button>
            </span>
          </div>
        </nav>
      </div>

      <form v-if="adding" class="form" @submit.prevent="createCharacter">
        <h2 class="form-title">新角色</h2>
        <p class="hint muted">编号用小写英文，例如 asuka。保存之后不能再改。</p>
        <label>
          编号
          <input
            v-model="newId"
            type="text"
            maxlength="40"
            autocapitalize="off"
            spellcheck="false"
            placeholder="小写英文"
          />
        </label>
        <label>
          名字
          <input v-model="newName" type="text" maxlength="40" />
        </label>
        <label>
          分组
          <select v-model="newGroup">
            <option v-for="group in draft.groups" :key="group" :value="group">{{ group }}</option>
          </select>
        </label>
        <p v-if="addError" class="status" role="alert">{{ addError }}</p>
        <div class="new-actions">
          <button type="submit" class="btn">添加</button>
          <button type="button" class="text-btn" @click="cancelAdd">取消</button>
        </div>
      </form>
      <form v-else-if="current" class="form" @submit.prevent="save">
        <div class="pair">
          <label>
            名字
            <input v-model="current.name" type="text" maxlength="40" />
          </label>
          <label>
            分组
            <select v-model="current.group">
              <option v-for="group in draft.groups" :key="group" :value="group">{{ group }}</option>
            </select>
          </label>
        </div>
        <label>
          一行介绍
          <input v-model="current.line" type="text" maxlength="80" />
        </label>

        <section class="block">
          <div class="block-head">
            <h2>角色卡片</h2>
            <button v-if="portraitPreview" type="button" class="text-btn" @click="clearPortrait">
              移除
            </button>
          </div>
          <p class="hint muted">世界观页的卡片图片。没有时显示「待补充」。选图后可以放大并剪裁。</p>
          <img v-if="portraitPreview" class="portrait-preview" :src="portraitPreview" alt="" />
          <label class="file">
            {{ portraitPreview ? '更换图片' : '选择图片' }}
            <input type="file" accept="image/png,image/jpeg,image/webp" @change="onPortrait" />
          </label>
        </section>

        <section class="block">
          <div class="block-head">
            <h2>角色视图</h2>
            <button type="button" class="text-btn" @click="addSheet">添加一套</button>
          </div>
          <p class="hint muted">多套三视图。选图后点保存才写入；可改名、排序、移除。</p>
          <div
            v-for="(sheet, index) in current.sheets || []"
            :key="index"
            class="sheet-row"
          >
            <input
              v-model="sheet.label"
              type="text"
              maxlength="20"
              placeholder="名称，例如家居服"
              aria-label="视图名称"
            />
            <img v-if="sheetPreviewAt(index)" class="sheet-preview" :src="sheetPreviewAt(index)" alt="" />
            <label class="file">
              {{ sheetPreviewAt(index) ? '更换图片' : '选择图片' }}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                @change="onSheetAt(index, $event)"
              />
            </label>
            <span class="nudge">
              <button
                type="button"
                class="text-btn"
                :disabled="index === 0"
                @click="moveSheet(index, -1)"
              >
                上移
              </button>
              <button
                type="button"
                class="text-btn"
                :disabled="!current.sheets || index === current.sheets.length - 1"
                @click="moveSheet(index, 1)"
              >
                下移
              </button>
              <button type="button" class="text-btn" @click="removeSheet(index)">移除</button>
            </span>
          </div>
        </section>
        <label>
          背景故事
          <textarea v-model="current.background" rows="5" maxlength="2000" />
        </label>

        <section v-for="section in sections" :key="section.key" class="block">
          <div class="block-head">
            <h2>{{ section.title }}</h2>
            <button type="button" class="text-btn" @click="addField(current[section.key])">
              添加一项
            </button>
          </div>
          <div v-for="(field, index) in current[section.key]" :key="index" class="field-row">
            <input
              v-model="field.label"
              type="text"
              maxlength="20"
              placeholder="名称"
              aria-label="名称"
            />
            <input
              v-model="field.value"
              type="text"
              maxlength="500"
              placeholder="内容，留空表示档案未写"
              aria-label="内容"
            />
            <button type="button" class="text-btn" @click="current[section.key].splice(index, 1)">
              删除
            </button>
          </div>
        </section>

        <section class="block">
          <div class="block-head">
            <h2>与其他角色的关系</h2>
            <button type="button" class="text-btn" @click="addRelation(current)">添加一条</button>
          </div>
          <p class="hint muted">这里的句子出现在角色详情里。关系图上的箭头在「关系图」里改。</p>
          <div v-for="(rel, index) in current.relations" :key="index" class="field-row">
            <select v-model="rel.targetId" aria-label="关系对象">
              <option v-for="person in others(current.id)" :key="person.id" :value="person.id">
                {{ person.name }}
              </option>
            </select>
            <input
              v-model="rel.text"
              type="text"
              maxlength="200"
              placeholder="一句话说明"
              aria-label="关系说明"
            />
            <button type="button" class="text-btn" @click="current.relations.splice(index, 1)">
              删除
            </button>
          </div>
        </section>
      </form>
    </div>

    <section v-else-if="tab === 'graph'" class="graph-edit">
      <div class="block-head">
        <h2>箭头</h2>
        <button type="button" class="text-btn" @click="addEdge">添加一条</button>
      </div>
      <p class="hint muted">从谁指向谁。勾上「双向」后两端都有箭头。文字写在箭头上。</p>
      <div v-for="(edge, index) in draft.relations" :key="index" class="edge-row">
        <select v-model="edge.from" aria-label="起点">
          <option v-for="person in draft.characters" :key="person.id" :value="person.id">
            {{ person.name }}
          </option>
        </select>
        <span class="arrow muted" aria-hidden="true">→</span>
        <select v-model="edge.to" aria-label="终点">
          <option v-for="person in draft.characters" :key="person.id" :value="person.id">
            {{ person.name }}
          </option>
        </select>
        <input
          v-model="edge.label"
          type="text"
          maxlength="20"
          placeholder="箭头上的字"
          aria-label="箭头文字"
        />
        <label class="mutual">
          <input v-model="edge.mutual" type="checkbox" />
          双向
        </label>
        <button type="button" class="text-btn" @click="draft.relations.splice(index, 1)">
          删除
        </button>
      </div>
    </section>

    <section v-else class="graph-edit">
      <h2>地图</h2>
      <p class="hint muted">示意地图。换一张图片，保存后出现在世界观页顶部。</p>
      <img class="map-preview" :src="mapPreview" alt="" />
      <label class="file">
        更换地图
        <input type="file" accept="image/png,image/jpeg,image/webp" @change="onMap" />
      </label>

      <div class="block-head place-head">
        <h2>地点</h2>
        <button type="button" class="text-btn" @click="addPlace">新增地点</button>
      </div>
      <p class="hint muted">同一区域里，上面的地点排在前面。区域可以选已有的，也可以写一个新的。说明可以留空。</p>
      <div v-for="(place, index) in draft.places" :key="index" class="place-row">
        <input
          v-model="place.name"
          type="text"
          maxlength="40"
          placeholder="名字"
          aria-label="地点名字"
        />
        <div class="place-area-field">
          <select
            :value="namingArea[index] ? '__new__' : place.area"
            aria-label="区域"
            @change="onAreaPick(index, $event)"
          >
            <option v-for="area in areaNames" :key="area" :value="area">{{ area }}</option>
            <option value="__new__">新区域</option>
          </select>
          <input
            v-if="namingArea[index]"
            v-model="place.area"
            :data-new-area="index"
            type="text"
            maxlength="20"
            placeholder="区域名称"
            aria-label="新区域名称"
            @blur="finishArea(index)"
            @keydown.enter.prevent="finishArea(index)"
          />
        </div>
        <input
          v-model="place.note"
          type="text"
          maxlength="200"
          placeholder="说明"
          aria-label="地点说明"
        />
        <span class="place-actions">
          <button
            type="button"
            class="text-btn"
            :disabled="index === 0"
            @click="movePlace(index, -1)"
          >
            上移
          </button>
          <button
            type="button"
            class="text-btn"
            :disabled="index === draft.places.length - 1"
            @click="movePlace(index, 1)"
          >
            下移
          </button>
          <button type="button" class="text-btn" @click="removePlace(index)">删除</button>
        </span>
      </div>
    </section>

    <PortraitCrop
      v-if="cropping"
      :file="cropping.file"
      @cancel="cropping = null"
      @confirm="applyPortrait"
    />

    <div class="savebar">
      <p class="status" :class="{ ok: messageOk }" role="status">{{ message }}</p>
      <button type="button" class="btn" :disabled="!dirty || saving" @click="save">
        {{ saving ? '保存中' : dirty ? '保存' : '已保存' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.back-link {
  margin-bottom: 14px;
}

h1 {
  font-size: clamp(28px, 4vw, 40px);
  margin-bottom: 10px;
}

.lead {
  max-width: 40em;
  margin-bottom: 18px;
  font-size: 14px;
}

.tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 18px;
}

.tabs button {
  min-height: var(--ctl-h-compact);
  padding: 8px 16px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--color-frame);
  color: var(--color-muted);
  font: inherit;
  cursor: pointer;
}

.tabs button.active {
  background: var(--color-accent);
  color: #fff;
}

.workspace {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: 24px;
  padding-bottom: 88px;
}

.roster-column {
  align-self: start;
  position: sticky;
  top: 16px;
}

.add-character {
  margin-bottom: 8px;
}

.groups-panel {
  margin-bottom: 18px;
}

.groups-panel .block-head {
  margin-bottom: 6px;
}

.groups-panel h2 {
  font-size: 15px;
}

.group-edit-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 8px;
}

.group-edit-row input {
  width: 100%;
  min-height: var(--ctl-h-compact);
  padding: 6px 8px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
  background: var(--color-paper);
  color: var(--color-text);
  font: inherit;
}

.form-title {
  font-size: 16px;
  font-family: var(--font-display);
  font-weight: 700;
  color: var(--color-text);
}

.new-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.roster-hint {
  margin: 0 0 8px;
}

.roster {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.roster-row.active .roster-name {
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px rgba(176, 61, 110, 0.35);
}

.roster-name {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.nudge {
  display: flex;
  gap: 8px;
  padding: 0 10px 4px;
}

.nudge button:disabled {
  opacity: 0.35;
  cursor: default;
}

.roster-group {
  font-size: 12px;
}

.form,
.graph-edit {
  display: grid;
  gap: 14px;
  padding-bottom: 88px;
}

.form {
  padding-bottom: 0;
}

.pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 140px;
  gap: 12px;
}

label {
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: var(--color-muted);
}

input,
select,
textarea {
  width: 100%;
  min-height: var(--ctl-h-compact);
  padding: 8px 10px;
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: 15px;
}

textarea {
  resize: vertical;
  line-height: 1.6;
}

.block h2,
.graph-edit h2 {
  font-size: 16px;
  font-family: var(--font-display);
  font-weight: 700;
  color: var(--color-text);
}

.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.hint {
  margin: -4px 0 8px;
  font-size: 13px;
}

.map-preview {
  display: block;
  width: min(100%, 720px);
  height: auto;
  margin-bottom: 8px;
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
}

.place-head {
  margin-top: 22px;
}

.place-area-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.place-area-field select,
.place-area-field input {
  width: 100%;
}

.place-row {
  display: grid;
  grid-template-columns: minmax(8em, 1fr) 7.5em minmax(0, 2fr) auto;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.place-actions {
  display: flex;
  gap: 8px;
}

.place-actions button:disabled {
  opacity: 0.35;
  cursor: default;
}

.portrait-preview {
  display: block;
  width: 120px;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  margin-bottom: 8px;
  border-radius: var(--radius-md);
  background: var(--color-frame);
}

.sheet-row {
  display: grid;
  gap: 8px;
  margin-bottom: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--color-frame);
}

.sheet-row:last-child {
  border-bottom: none;
  margin-bottom: 0;
  padding-bottom: 0;
}

.sheet-preview {
  display: block;
  width: min(100%, 520px);
  height: auto;
  margin-bottom: 8px;
  padding: 8px;
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-frame);
}

label.file {
  display: inline-flex;
  width: fit-content;
  color: var(--color-accent-ink);
  cursor: pointer;
}

.file input {
  display: none;
}

.field-row,
.edge-row {
  display: grid;
  grid-template-columns: 7em minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.edge-row {
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) 8em auto auto;
}

.arrow {
  text-align: center;
}

.mutual {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.mutual input {
  width: auto;
  min-height: 0;
}

.text-btn {
  border: none;
  background: none;
  color: var(--color-accent-ink);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}

.savebar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: center;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
  background: var(--color-bar);
  border-top: 1px solid var(--color-hairline);
}

.status {
  min-height: 1.4em;
  font-size: 14px;
  color: var(--color-accent-ink);
}

.btn:disabled {
  opacity: 0.45;
  cursor: default;
}

@media (max-width: 800px) {
  .workspace {
    grid-template-columns: 1fr;
  }

  .roster-column {
    position: static;
  }

  .roster {
    flex-direction: row;
    overflow-x: auto;
  }

  .roster-row {
    flex: none;
  }

  .pair,
  .field-row,
  .edge-row,
  .place-row {
    grid-template-columns: 1fr;
  }
}
</style>


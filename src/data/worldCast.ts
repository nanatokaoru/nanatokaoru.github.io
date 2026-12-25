import type {
  CharacterRelation,
  CharacterSheet,
  ProfileField,
  WorldCharacter,
  WorldPlace,
  WorldRelation,
} from './world'

export interface WorldCastFile {
  characters: WorldCharacter[]
  relations: WorldRelation[]
  places: WorldPlace[]
  map: string
  groups: string[]
}

const DEFAULT_GROUPS = ['学生', '家人', '其他']
const MAX_SHEET_BYTES = 8 * 1024 * 1024

function sheetSrcOk(src: string, id: string): boolean {
  if (
    src === `/characters/${id}.png` ||
    src === `/characters/${id}.jpg` ||
    src === `/characters/${id}.webp`
  ) {
    return true
  }
  return (
    new RegExp(`^/characters/${id}-sheet-\\d+\\.(png|jpg|webp)$`).test(src)
  )
}

function sheetsOf(
  row: { sheets?: unknown; sheet?: unknown },
  id: string,
): { sheets: CharacterSheet[] } | Record<string, never> {
  const rawSheets = row.sheets
  if (Array.isArray(rawSheets) && rawSheets.length > 0) {
    if (rawSheets.length > 20) throw new Error(`${id} 的角色视图太多了`)
    const seen = new Set<string>()
    const sheets = rawSheets.map((item, index) => {
      if (!item || typeof item !== 'object') throw new Error(`${id} 的第 ${index + 1} 套视图格式不对`)
      const entry = item as CharacterSheet
      const label = text(entry.label ?? '', `${id} 的第 ${index + 1} 套视图名称`, 20)
      const src = text(entry.src, `${id} 的第 ${index + 1} 套视图路径`, 80)
      if (!sheetSrcOk(src, id)) throw new Error(`${id} 的角色视图路径无效`)
      if (seen.has(src)) throw new Error(`${id} 的角色视图路径重复了`)
      seen.add(src)
      return { label, src }
    })
    return { sheets }
  }

  if (row.sheet == null || row.sheet === '') return {}
  const src = text(row.sheet, `${id} 的角色视图`, 80)
  if (!sheetSrcOk(src, id)) throw new Error(`${id} 的角色视图路径无效`)
  return { sheets: [{ label: '三视图', src }] }
}

function groupsOf(value: unknown, characters: WorldCharacter[]): string[] {
  if (value == null) {
    const groups = [...DEFAULT_GROUPS]
    for (const character of characters) {
      if (character.group && !groups.includes(character.group)) groups.push(character.group)
    }
    return groups
  }
  if (!Array.isArray(value) || value.length < 1 || value.length > 40) throw new Error('分组列表无效')
  const groups: string[] = []
  for (let i = 0; i < value.length; i++) {
    const name = text(value[i], `第 ${i + 1} 个分组`, 20)
    if (!name) throw new Error('有一个分组没有名字')
    if (groups.includes(name)) throw new Error(`分组「${name}」重复了`)
    groups.push(name)
  }
  for (const character of characters) {
    if (!groups.includes(character.group)) {
      throw new Error(`${character.name} 的分组无效`)
    }
  }
  return groups
}

function portraitOf(value: unknown, id: string): { portrait: string } | Record<string, never> {
  if (value == null || value === '') return {}
  const portrait = text(value, `${id} 的卡片图片`, 80)
  const allowed = ['png', 'jpg', 'webp'].map((ext) => `/characters/${id}-card.${ext}`)
  if (!allowed.includes(portrait)) throw new Error(`${id} 的卡片图片路径无效`)
  return { portrait }
}

function sniffSheet(bytes: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp'
  }
  return null
}

function decodeImage(base64: string): { ext: 'png' | 'jpg' | 'webp'; bytes: Uint8Array } {
  const cleaned = base64.replace(/\s/g, '')
  if (!cleaned || cleaned.length > 12_000_000) throw new Error('图片太大')
  const binary = atob(cleaned)
  if (binary.length < 32 || binary.length > MAX_SHEET_BYTES) throw new Error('图片太大')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const ext = sniffSheet(bytes)
  if (!ext) throw new Error('图片格式只支持 png、jpg、webp')
  return { ext, bytes }
}

/** Decode an uploaded turnaround; with `slot` write `{id}-sheet-{slot}.ext`. */
export function characterSheetImage(
  id: string,
  base64: string,
  slot?: number,
): { fileName: string; bytes: Uint8Array } {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error('角色编号无效')
  const image = decodeImage(base64)
  if (slot != null) {
    if (!Number.isInteger(slot) || slot < 0) throw new Error('视图序号无效')
    return { fileName: `${id}-sheet-${slot}.${image.ext}`, bytes: image.bytes }
  }
  return { fileName: `${id}.${image.ext}`, bytes: image.bytes }
}

/** Card portrait. The file name stays apart from the turnaround `{id}.png`. */
export function characterPortraitImage(
  id: string,
  base64: string,
): { fileName: string; bytes: Uint8Array } {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error('角色编号无效')
  const image = decodeImage(base64)
  return { fileName: `${id}-card.${image.ext}`, bytes: image.bytes }
}

/** Decode a replacement for the world map. The public file name stays world-map. */
export function worldMapImage(base64: string): { fileName: string; bytes: Uint8Array } {
  const image = decodeImage(base64)
  return { fileName: `world-map.${image.ext}`, bytes: image.bytes }
}

function text(value: unknown, where: string, max: number) {
  if (typeof value !== 'string') throw new Error(`${where} 必须是文字`)
  const next = value.trim()
  if (next.length > max) throw new Error(`${where} 太长`)
  return next
}

function fields(value: unknown, where: string): ProfileField[] {
  if (!Array.isArray(value)) throw new Error(`${where} 格式不对`)
  if (value.length > 12) throw new Error(`${where} 太多了`)
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`${where} 第 ${index + 1} 项格式不对`)
    const row = item as ProfileField
    const label = text(row.label, `${where} 第 ${index + 1} 项的名称`, 20)
    if (!label) throw new Error(`${where} 有一项没有名称`)
    return { label, value: text(row.value, `${where}「${label}」`, 500) }
  })
}

function relationsOf(value: unknown, id: string, ids: Set<string>): CharacterRelation[] {
  if (!Array.isArray(value)) throw new Error(`${id} 的关系格式不对`)
  if (value.length > 20) throw new Error(`${id} 的关系太多了`)
  // The same person can appear more than once: two different relations, e.g. 同学 and 竞争对手.
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`${id} 的第 ${index + 1} 条关系格式不对`)
    const row = item as CharacterRelation
    const targetId = text(row.targetId, `${id} 的关系对象`, 40)
    if (!ids.has(targetId)) throw new Error(`${id} 的关系指向了不存在的角色`)
    if (targetId === id) throw new Error(`${id} 不能和自己建立关系`)
    const note = text(row.text, `${id} 的关系说明`, 200)
    if (!note) throw new Error(`${id} 有一条关系没有说明`)
    return { targetId, text: note }
  })
}

/** Check a cast document before it is written back to world-cast.json. */
export function normalizeWorldCast(input: unknown): WorldCastFile {
  if (!input || typeof input !== 'object') throw new Error('请求无效')
  const body = input as {
    characters?: unknown
    relations?: unknown
    places?: unknown
    map?: unknown
    groups?: unknown
  }
  if (
    !Array.isArray(body.characters) ||
    body.characters.length < 1 ||
    body.characters.length > 40
  ) {
    throw new Error('角色列表无效')
  }

  const ids = new Set<string>()
  const characters = body.characters.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`第 ${index + 1} 个角色格式不对`)
    const row = item as WorldCharacter & { sheet?: unknown }
    const id = text(row.id, `第 ${index + 1} 个角色的编号`, 40)
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`${id || '角色'} 的编号无效`)
    if (ids.has(id)) throw new Error(`编号 ${id} 重复了`)
    ids.add(id)
    const name = text(row.name, `${id} 的名字`, 40)
    if (!name) throw new Error(`${id} 没有名字`)
    const group = text(row.group, `${name} 的分组`, 20)
    if (!group) throw new Error(`${name} 的分组无效`)
    const character: WorldCharacter = {
      id,
      name,
      group,
      line: text(row.line, `${name} 的一行介绍`, 80),
      ...sheetsOf(row, id),
      ...portraitOf(row.portrait, id),
      basics: fields(row.basics, `${name} 的基本信息`),
      personality: fields(row.personality, `${name} 的性格特质`),
      background: text(row.background, `${name} 的背景故事`, 2000),
      motives: fields(row.motives, `${name} 的动机与目标`),
      abilities: fields(row.abilities, `${name} 的能力与弱点`),
      relations: row.relations,
    }
    return character
  })

  const cast = characters.map((character) => ({
    ...character,
    relations: relationsOf(character.relations, character.name, ids),
  }))

  const groups = groupsOf(body.groups, cast)

  if (!Array.isArray(body.relations) || body.relations.length > 80) throw new Error('关系图无效')
  const edges = new Set<string>()
  const relations = body.relations.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`关系图第 ${index + 1} 条格式不对`)
    const row = item as WorldRelation
    const from = text(row.from, `关系图第 ${index + 1} 条的起点`, 40)
    const to = text(row.to, `关系图第 ${index + 1} 条的终点`, 40)
    if (!ids.has(from) || !ids.has(to)) throw new Error('关系图指向了不存在的角色')
    if (from === to) throw new Error('关系图不能从一个人指向自己')
    const label = text(row.label, `关系图「${from} → ${to}」`, 20)
    if (!label) throw new Error('关系图有一条箭头没有文字')
    // Same pair with different words is allowed (multiple relations); only an exact copy is rejected.
    const key = `${from}->${to}:${label}`
    if (edges.has(key)) throw new Error('关系图里有完全相同的箭头')
    edges.add(key)
    return row.mutual ? { from, to, label, mutual: true as const } : { from, to, label }
  })

  const places = placesOf(body.places)
  const map = mapOf(body.map)

  return { characters: cast, relations, places, map, groups }
}

function placesOf(value: unknown): WorldPlace[] {
  if (value == null) return []
  if (!Array.isArray(value) || value.length > 40) throw new Error('地点列表无效')
  const names = new Set<string>()
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`第 ${index + 1} 个地点格式不对`)
    const row = item as WorldPlace
    const name = text(row.name, `第 ${index + 1} 个地点的名字`, 40)
    if (!name) throw new Error('有一个地点没有名字')
    if (names.has(name)) throw new Error(`地点「${name}」重复了`)
    names.add(name)
    const area = text(row.area, `${name} 的区域`, 20)
    if (!area) throw new Error(`${name} 没有区域`)
    return { name, area, note: text(row.note, `${name} 的说明`, 200) }
  })
}

function mapOf(value: unknown): string {
  if (value == null || value === '') return '/world-map.webp'
  const map = text(value, '地图', 40)
  if (map !== '/world-map.png' && map !== '/world-map.jpg' && map !== '/world-map.webp') {
    throw new Error('地图路径无效')
  }
  return map
}

import type {
  CharacterRelation,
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
}

const GROUPS = new Set(['学生', '家人', '其他'])
const MAX_SHEET_BYTES = 8 * 1024 * 1024

function sheetOf(value: unknown, id: string): { sheet: string } | Record<string, never> {
  if (value == null || value === '') return {}
  const sheet = text(value, `${id} 的角色视图`, 80)
  if (
    sheet !== `/characters/${id}.png` &&
    sheet !== `/characters/${id}.jpg` &&
    sheet !== `/characters/${id}.webp`
  ) {
    throw new Error(`${id} 的角色视图路径无效`)
  }
  return { sheet }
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

/** Decode an uploaded turnaround and decide its file name from the image itself. */
export function characterSheetImage(
  id: string,
  base64: string,
): { fileName: string; bytes: Uint8Array } {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error('角色编号无效')
  const image = decodeImage(base64)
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
    const row = item as WorldCharacter
    const id = text(row.id, `第 ${index + 1} 个角色的编号`, 40)
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`${id || '角色'} 的编号无效`)
    if (ids.has(id)) throw new Error(`编号 ${id} 重复了`)
    ids.add(id)
    const name = text(row.name, `${id} 的名字`, 40)
    if (!name) throw new Error(`${id} 没有名字`)
    const group = text(row.group, `${name} 的分组`, 10)
    if (!GROUPS.has(group)) throw new Error(`${name} 的分组无效`)
    const character = {
      id,
      name,
      group: group as WorldCharacter['group'],
      line: text(row.line, `${name} 的一行介绍`, 80),
      ...sheetOf(row.sheet, id),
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

  return { characters: cast, relations, places, map }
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
  if (value == null || value === '') return '/world-map.jpg'
  const map = text(value, '地图', 40)
  if (map !== '/world-map.png' && map !== '/world-map.jpg' && map !== '/world-map.webp') {
    throw new Error('地图路径无效')
  }
  return map
}

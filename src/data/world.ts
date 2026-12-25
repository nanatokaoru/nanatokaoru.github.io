// 角色和关系图存在 world-cast.json，本地开发页 /world/edit 会写回这个文件。
import cast from './world-cast.json'

export interface ProfileField {
  label: string
  value: string
}

export interface CharacterRelation {
  /** 名册里的角色 id；点了可以切到对方的详情。 */
  targetId: string
  text: string
}

export interface CharacterSheet {
  label: string
  src: string
}

export interface WorldCharacter {
  id: string
  name: string
  group: string
  line: string
  /** 多套三视图，例如 /characters/nana-sheet-0.png。没有就不显示。 */
  sheets?: CharacterSheet[]
  /** 角色卡片图片，例如 /characters/nana-card.jpg。没有就显示「待补充」。 */
  portrait?: string
  basics: ProfileField[]
  personality: ProfileField[]
  background: string
  motives: ProfileField[]
  abilities: ProfileField[]
  relations: CharacterRelation[]
}

export interface WorldPlace {
  name: string
  area: string
  note: string
}

export interface WorldNode {
  id: string
  label: string
  x: number
  y: number
}

/** 箭头从 from 指向 to，文字是 to 是 from 的什么；mutual 为相互关系，两端都带箭头。 */
export interface WorldRelation {
  from: string
  to: string
  label: string
  mutual?: boolean
}

export const BLANK = '档案未写'

export let WORLD_CHARACTERS = cast.characters as WorldCharacter[]

export let WORLD_PLACES = cast.places as WorldPlace[]

/** 示意地图，例如 /world-map.webp。 */
export let WORLD_MAP = cast.map as string

const DEFAULT_GROUPS = ['学生', '家人', '其他']

function groupsFromCast(data: typeof cast): string[] {
  const listed = (data as { groups?: string[] }).groups
  if (Array.isArray(listed) && listed.length > 0) return listed
  const groups = [...DEFAULT_GROUPS]
  for (const character of data.characters as WorldCharacter[]) {
    if (character.group && !groups.includes(character.group)) groups.push(character.group)
  }
  return groups
}

export let WORLD_GROUPS = groupsFromCast(cast)

// 坐标是示意用的画布位置（1000 × 640），调整布局时只改这里。
export const WORLD_NODES: WorldNode[] = [
  { id: 'shinobu', label: '千草忍', x: 110, y: 120 },
  { id: 'nanafather', label: '奈奈的爸爸', x: 110, y: 320 },
  { id: 'miyu', label: '川上未祐', x: 110, y: 540 },
  { id: 'hiroshi', label: '矢神浩史', x: 290, y: 110 },
  { id: 'nana', label: '千草奈奈', x: 290, y: 320 },
  { id: 'yukari', label: '睦月由香里', x: 290, y: 540 },
  { id: 'kikuko', label: '矢神喜久子', x: 520, y: 110 },
  { id: 'ryoko', label: '馆凉子', x: 520, y: 320 },
  { id: 'domoto', label: '堂本', x: 520, y: 540 },
  { id: 'toshihiko', label: '杉村俊彦', x: 700, y: 110 },
  { id: 'asuka', label: '杉村明日香', x: 700, y: 220 },
  { id: 'hoshino', label: '星野', x: 700, y: 540 },
  { id: 'waka', label: '杉村和香', x: 880, y: 110 },
  { id: 'kaoru', label: '杉村薰', x: 860, y: 320 },
  { id: 'grandpa', label: '薰的爷爷', x: 880, y: 540 },
]

export let WORLD_RELATIONS = cast.relations as WorldRelation[]

// 编辑页保存会改写这份 JSON。在这里接住更新，避免整页刷新把正在编辑的位置清掉。
const hot = (
  import.meta as ImportMeta & {
    hot?: {
      accept: (dep: string, cb: (mod: { default?: typeof cast } | undefined) => void) => void
    }
  }
).hot
if (hot) {
  hot.accept('./world-cast.json', (mod) => {
    const next = mod?.default
    if (!next) return
    WORLD_CHARACTERS = next.characters as WorldCharacter[]
    WORLD_RELATIONS = next.relations as WorldRelation[]
    WORLD_PLACES = next.places as WorldPlace[]
    WORLD_MAP = next.map as string
    WORLD_GROUPS = groupsFromCast(next)
  })
}

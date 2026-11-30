import { describe, expect, it } from 'vitest'
import { characterPortraitImage, characterSheetImage, normalizeWorldCast, worldMapImage } from '../worldCast'

const cast = {
  characters: [
    {
      id: 'nana',
      name: '千草奈奈',
      group: '学生',
      line: '副会长',
      basics: [{ label: '年龄', value: '17岁' }],
      personality: [],
      background: '优等生。',
      motives: [],
      abilities: [],
      relations: [{ targetId: 'kaoru', text: '同学' }],
    },
    {
      id: 'kaoru',
      name: '杉村薰',
      group: '学生',
      line: '',
      basics: [],
      personality: [],
      background: '',
      motives: [],
      abilities: [],
      relations: [],
    },
  ],
  relations: [{ from: 'nana', to: 'kaoru', label: '同学', mutual: true }],
}

describe('normalizeWorldCast', () => {
  it('keeps a valid cast, including a two-way arrow', () => {
    const next = normalizeWorldCast(cast)
    expect(next.characters[0]?.name).toBe('千草奈奈')
    expect(next.relations[0]).toEqual({ from: 'nana', to: 'kaoru', label: '同学', mutual: true })
  })

  it('rejects a relation aimed at nobody', () => {
    const broken = structuredClone(cast)
    broken.characters[0].relations[0].targetId = 'missing'
    expect(() => normalizeWorldCast(broken)).toThrow(/不存在的角色/)
  })

  it('allows several relations between the same two people', () => {
    const multi = structuredClone(cast)
    multi.characters[0].relations.push({ targetId: 'kaoru', text: '竞争对手' })
    multi.relations.push({ from: 'nana', to: 'kaoru', label: '竞争对手', mutual: true })
    const next = normalizeWorldCast(multi)
    expect(next.relations).toHaveLength(2)
    expect(next.characters[0].relations).toHaveLength(2)
  })

  it('migrates legacy sheet into sheets', () => {
    const next = structuredClone(cast)
    Object.assign(next.characters[0], { sheet: '/characters/nana.png' })
    const saved = normalizeWorldCast(next)
    expect(saved.characters[0]?.sheets).toEqual([{ label: '三视图', src: '/characters/nana.png' }])
    expect(saved.characters[0]).not.toHaveProperty('sheet')
  })

  it('keeps an explicit groups order and rejects unknown group', () => {
    const next = structuredClone(cast)
    Object.assign(next, { groups: ['家人', '学生'] })
    expect(normalizeWorldCast(next).groups).toEqual(['家人', '学生'])
    next.characters[0].group = '白鸟'
    expect(() => normalizeWorldCast(next)).toThrow(/分组/)
  })

  it('defaults groups when omitted', () => {
    const saved = normalizeWorldCast(cast)
    expect(saved.groups).toEqual(expect.arrayContaining(['学生', '家人', '其他']))
  })

  it('rejects a turnaround pointed at someone else', () => {
    const broken = structuredClone(cast)
    Object.assign(broken.characters[0], { sheet: '/characters/kaoru.png' })
    expect(() => normalizeWorldCast(broken)).toThrow(/角色视图路径无效/)
  })

  it('keeps a card portrait that belongs to that character', () => {
    const next = structuredClone(cast)
    Object.assign(next.characters[0], { portrait: '/characters/nana-card.jpg' })
    expect(normalizeWorldCast(next).characters[0]?.portrait).toBe('/characters/nana-card.jpg')
  })

  it('rejects a card portrait pointed at someone else', () => {
    const broken = structuredClone(cast)
    Object.assign(broken.characters[0], { portrait: '/characters/kaoru-card.jpg' })
    expect(() => normalizeWorldCast(broken)).toThrow(/卡片图片路径无效/)
  })

  it('names an uploaded card image apart from the turnaround', () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    expect(characterPortraitImage('nana', png).fileName).toBe('nana-card.png')
  })

  it('names an uploaded png after the character', () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    const image = characterSheetImage('nana', png)
    expect(image.fileName).toBe('nana.png')
    expect(image.bytes[0]).toBe(0x89)
  })

  it('names a slotted turnaround apart from the legacy file', () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    expect(characterSheetImage('nana', png, 0).fileName).toBe('nana-sheet-0.png')
  })

  it('keeps places and the map path', () => {
    const next = structuredClone(cast)
    Object.assign(next, {
      map: '/world-map.png',
      places: [{ name: '樱沟高中', area: '东京', note: '学校' }],
    })
    const saved = normalizeWorldCast(next)
    expect(saved.map).toBe('/world-map.png')
    expect(saved.places).toEqual([{ name: '樱沟高中', area: '东京', note: '学校' }])
  })

  it('keeps a place bound to a new area', () => {
    const next = structuredClone(cast)
    Object.assign(next, { places: [{ name: '乡间别墅', area: '水户', note: '' }] })
    expect(normalizeWorldCast(next).places[0]?.area).toBe('水户')
  })

  it('rejects a place without an area', () => {
    const broken = structuredClone(cast)
    Object.assign(broken, { places: [{ name: '乡间别墅', area: '  ', note: '' }] })
    expect(() => normalizeWorldCast(broken)).toThrow(/没有区域/)
  })

  it('rejects a repeated place name', () => {
    const broken = structuredClone(cast)
    Object.assign(broken, {
      places: [
        { name: '神社', area: '东京', note: '' },
        { name: '神社', area: '冲绳', note: '' },
      ],
    })
    expect(() => normalizeWorldCast(broken)).toThrow(/重复了/)
  })

  it('names an uploaded map from the image type', () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    expect(worldMapImage(png).fileName).toBe('world-map.png')
  })

  it('rejects an exact copy of an arrow', () => {
    const broken = structuredClone(cast)
    broken.relations.push({ from: 'nana', to: 'kaoru', label: '同学', mutual: false })
    expect(() => normalizeWorldCast(broken)).toThrow(/完全相同的箭头/)
  })
})

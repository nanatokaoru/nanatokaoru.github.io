import { describe, expect, it } from 'vitest'
import { layoutRelationEdges, samplePath } from '../relationLayout'
import { WORLD_NODES, WORLD_RELATIONS } from '../world'

function distanceToSegment(
  label: { lx: number; ly: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((label.lx - a.x) * dx + (label.ly - a.y) * dy) / len2))
  return Math.hypot(label.lx - (a.x + dx * t), label.ly - (a.y + dy * t))
}

function inside(p: { x: number; y: number }, node: { x: number; y: number }, pad = 0) {
  return Math.abs(p.x - node.x) <= 60 + pad && Math.abs(p.y - node.y) <= 20 + pad
}

describe('layoutRelationEdges', () => {
  it('bends parallel arrows around the person standing between them', () => {
    const { edges } = layoutRelationEdges(WORLD_NODES, WORLD_RELATIONS)
    const bundle = edges.filter(
      (e) => (e.from === 'nana' && e.to === 'kaoru') || (e.from === 'kaoru' && e.to === 'nana'),
    )
    const ryoko = WORLD_NODES.find((n) => n.id === 'ryoko')
    expect(bundle).toHaveLength(3)
    expect(ryoko).toBeTruthy()
    for (const edge of bundle) {
      for (const point of samplePath(edge.d)) {
        expect(inside(point, ryoko!, -2)).toBe(false)
      }
      expect(inside({ x: edge.lx, y: edge.ly }, ryoko!, 8)).toBe(false)
    }
    for (let i = 0; i < bundle.length; i++) {
      for (let j = i + 1; j < bundle.length; j++) {
        const dist = Math.hypot(bundle[i].lx - bundle[j].lx, bundle[i].ly - bundle[j].ly)
        expect(dist).toBeGreaterThan(24)
      }
    }
  })

  it('does not draw an arrow through some other character', () => {
    const { edges } = layoutRelationEdges(WORLD_NODES, WORLD_RELATIONS)
    for (const edge of edges) {
      for (const node of WORLD_NODES) {
        if (node.id === edge.from || node.id === edge.to) continue
        for (const point of samplePath(edge.d)) {
          expect(inside(point, node), `${edge.label} through ${node.id}`).toBe(false)
        }
      }
    }
  })

  it('keeps those labels off the arrows that cross underneath', () => {
    const { edges } = layoutRelationEdges(WORLD_NODES, WORLD_RELATIONS)
    const bundle = edges.filter(
      (edge) => (edge.from === 'nana' && edge.to === 'kaoru') || (edge.from === 'kaoru' && edge.to === 'nana'),
    )
    const crossing = edges.filter(
      (edge) =>
        (edge.from === 'kaoru' && (edge.to === 'domoto' || edge.to === 'hoshino')) ||
        (edge.to === 'kaoru' && (edge.from === 'domoto' || edge.from === 'hoshino')),
    )
    for (const label of bundle) {
      for (const edge of crossing) {
        const points = samplePath(edge.d)
        for (let i = 1; i < points.length; i++) {
          const dist = distanceToSegment(label, points[i - 1], points[i])
          expect(dist).toBeGreaterThan(18)
        }
      }
    }
  })

  it('leaves a clear arrow straight', () => {
    const { edges } = layoutRelationEdges(
      [
        { id: 'a', x: 100, y: 100 },
        { id: 'b', x: 400, y: 100 },
      ],
      [{ from: 'a', to: 'b', label: '朋友' }],
    )
    expect(edges[0].d).not.toContain('Q')
  })
})

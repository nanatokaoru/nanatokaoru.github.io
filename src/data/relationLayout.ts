// Lay out directed relation arrows so a line never cuts through a character,
// and parallel labels between the same two people stay apart.

export interface LayoutNode {
  id: string
  x: number
  y: number
}

export interface LayoutRelation {
  from: string
  to: string
  label: string
  mutual?: boolean
}

export interface LayoutEdge {
  key: string
  from: string
  to: string
  label: string
  mutual: boolean
  d: string
  lx: number
  ly: number
}

const HALF_W = 60
const HALF_H = 20
const END_PAD = 8
const CLEAR = 18
const LANE_GAP = 38
const LABEL_LIFT = 16
const FAN = 12

interface Point {
  x: number
  y: number
}

interface Route {
  d: string
  samples: Point[]
  laneA: Point
  laneB: Point
  nx: number
  ny: number
  offset: number
}

function pairKey(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function distToBox(x: number, y: number, node: LayoutNode) {
  const dx = Math.max(Math.abs(x - node.x) - HALF_W, 0)
  const dy = Math.max(Math.abs(y - node.y) - HALF_H, 0)
  return Math.hypot(dx, dy)
}

function nearest(x: number, y: number, nodes: LayoutNode[]) {
  let best = Infinity
  for (const node of nodes) best = Math.min(best, distToBox(x, y, node))
  return best
}

function facePoint(node: LayoutNode, toward: LayoutNode, nx: number, ny: number, spread: number) {
  const dx = toward.x - node.x
  const dy = toward.y - node.y
  const t = Math.min((HALF_W + END_PAD) / Math.abs(dx || 1e-6), (HALF_H + END_PAD) / Math.abs(dy || 1e-6))
  const s = Math.max(-14, Math.min(14, spread))
  return { x: node.x + dx * t + nx * s, y: node.y + dy * t + ny * s }
}

function segmentHits(a: Point, b: Point, node: LayoutNode, pad: number) {
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const x = a.x + (b.x - a.x) * t
    const y = a.y + (b.y - a.y) * t
    if (distToBox(x, y, node) < pad) return true
  }
  return false
}

function clearance(from: LayoutNode, to: LayoutNode, nx: number, ny: number, obstacles: LayoutNode[]) {
  const start = facePoint(from, to, nx, ny, 0)
  const end = facePoint(to, from, nx, ny, 0)
  let need = 0
  for (const node of obstacles) {
    if (!segmentHits(start, end, node, 2)) continue
    const corners = [
      { x: node.x - HALF_W, y: node.y - HALF_H },
      { x: node.x + HALF_W, y: node.y - HALF_H },
      { x: node.x - HALF_W, y: node.y + HALF_H },
      { x: node.x + HALF_W, y: node.y + HALF_H },
    ]
    let maxSide = -Infinity
    for (const corner of corners) {
      maxSide = Math.max(maxSide, (corner.x - start.x) * nx + (corner.y - start.y) * ny)
    }
    need = Math.max(need, maxSide + CLEAR)
  }
  return need
}

function quadSamples(from: Point, control: Point, to: Point) {
  const points: Point[] = []
  for (let i = 1; i <= 8; i++) {
    const t = i / 8
    const u = 1 - t
    points.push({
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    })
  }
  return points
}

function buildRoute(
  from: LayoutNode,
  to: LayoutNode,
  nx: number,
  ny: number,
  offset: number,
  spread: number,
): Route {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const start = facePoint(from, to, nx, ny, spread)
  const end = facePoint(to, from, nx, ny, spread)
  if (Math.abs(offset) < 1) {
    return { d: `M ${start.x} ${start.y} L ${end.x} ${end.y}`, samples: [start, end], laneA: start, laneB: end, nx, ny, offset }
  }

  const stub = 16
  const along = 20
  const out = { x: start.x + ux * stub, y: start.y + uy * stub }
  const inn = { x: end.x - ux * stub, y: end.y - uy * stub }
  const corner1 = { x: out.x + nx * offset, y: out.y + ny * offset }
  const corner2 = { x: inn.x + nx * offset, y: inn.y + ny * offset }
  const laneA = { x: out.x + ux * along + nx * offset, y: out.y + uy * along + ny * offset }
  const laneB = { x: inn.x - ux * along + nx * offset, y: inn.y - uy * along + ny * offset }
  const bend1 = quadSamples(out, corner1, laneA)
  const bend2 = quadSamples(laneB, corner2, inn)
  const samples = [start, out, ...bend1, laneB, ...bend2, end]
  const d = [
    `M ${start.x} ${start.y}`,
    `L ${out.x} ${out.y}`,
    `Q ${corner1.x} ${corner1.y} ${laneA.x} ${laneA.y}`,
    `L ${laneB.x} ${laneB.y}`,
    `Q ${corner2.x} ${corner2.y} ${inn.x} ${inn.y}`,
    `L ${end.x} ${end.y}`,
  ].join(' ')
  return { d, samples, laneA, laneB, nx, ny, offset }
}

function pathClear(route: Route, obstacles: LayoutNode[]) {
  return route.samples.every((point) => obstacles.every((node) => distToBox(point.x, point.y, node) >= CLEAR))
}

function chooseOffsets(count: number, from: LayoutNode, to: LayoutNode, obstacles: LayoutNode[]) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const fan = (i: number) => (count === 1 ? 0 : (i - (count - 1) / 2) * FAN)

  const attempt = (offsets: number[]) => {
    const routes = offsets.map((offset, i) => buildRoute(from, to, nx, ny, offset, fan(i)))
    return routes.every((route) => pathClear(route, obstacles)) ? offsets : null
  }

  const needPos = clearance(from, to, nx, ny, obstacles)
  const needNeg = clearance(from, to, -nx, -ny, obstacles)
  if (needPos === 0 && needNeg === 0) {
    const centered = attempt(Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * LANE_GAP))
    if (centered) return { nx, ny, offsets: centered }
  }

  const sides = [
    { sign: 1, need: needPos },
    { sign: -1, need: needNeg },
  ].sort((a, b) => a.need - b.need)
  for (const side of sides) {
    for (let extra = 0; extra < 8; extra++) {
      const base = Math.max(side.need, LANE_GAP / 2) + extra * 12
      const offsets = Array.from({ length: count }, (_, i) => side.sign * (base + i * LANE_GAP))
      const hit = attempt(offsets)
      if (hit) return { nx, ny, offsets: hit }
    }
  }

  const fallback = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * LANE_GAP)
  return { nx, ny, offsets: fallback }
}

function distToSegment(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2))
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t))
}

function labelFor(route: Route, nodes: LayoutNode[], others: Route[], taken: Point[]) {
  const lift = route.offset === 0 ? -1 : Math.sign(route.offset)
  let best = { x: (route.laneA.x + route.laneB.x) / 2, y: (route.laneA.y + route.laneB.y) / 2 }
  let bestScore = -1
  for (let i = 1; i <= 24; i++) {
    const t = i / 25
    const x = route.laneA.x + (route.laneB.x - route.laneA.x) * t
    const y = route.laneA.y + (route.laneB.y - route.laneA.y) * t
    const point = { x: x + route.nx * lift * LABEL_LIFT, y: y + route.ny * lift * LABEL_LIFT }
    let score = nearest(point.x, point.y, nodes)
    for (const other of others) {
      if (other === route) continue
      for (let s = 1; s < other.samples.length; s++) {
        score = Math.min(score, distToSegment(point, other.samples[s - 1], other.samples[s]))
      }
    }
    for (const label of taken) score = Math.min(score, Math.hypot(point.x - label.x, point.y - label.y))
    score *= 1 - Math.abs(t - 0.5) * 0.08
    if (score > bestScore) {
      bestScore = score
      best = point
    }
  }
  return best
}

export function samplePath(d: string) {
  const tokens = d.match(/[MLQ]|-?\d+(?:\.\d+)?/g) ?? []
  const points: Point[] = []
  let i = 0
  let x = 0
  let y = 0
  while (i < tokens.length) {
    const cmd = tokens[i++]
    if (cmd === 'M' || cmd === 'L') {
      x = Number(tokens[i++])
      y = Number(tokens[i++])
      points.push({ x, y })
    } else if (cmd === 'Q') {
      const cx = Number(tokens[i++])
      const cy = Number(tokens[i++])
      const x2 = Number(tokens[i++])
      const y2 = Number(tokens[i++])
      points.push(...quadSamples({ x, y }, { x: cx, y: cy }, { x: x2, y: y2 }))
      x = x2
      y = y2
    }
  }
  return points
}

export function layoutRelationEdges(nodes: LayoutNode[], relations: LayoutRelation[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const groups = new Map<string, { index: number; rel: LayoutRelation }[]>()
  relations.forEach((rel, index) => {
    const list = groups.get(pairKey(rel.from, rel.to)) ?? []
    list.push({ index, rel })
    groups.set(pairKey(rel.from, rel.to), list)
  })

  const routes = new Map<number, Route>()
  for (const group of groups.values()) {
    const first = group[0].rel
    const a = byId.get(first.from)
    const b = byId.get(first.to)
    if (!a || !b) continue
    const obstacles = nodes.filter((node) => node.id !== a.id && node.id !== b.id)
    const { nx, ny, offsets } = chooseOffsets(group.length, a, b, obstacles)
    group.forEach((item, i) => {
      const from = byId.get(item.rel.from)
      const to = byId.get(item.rel.to)
      if (!from || !to) return
      const spread = group.length === 1 ? 0 : (i - (group.length - 1) / 2) * FAN
      routes.set(item.index, buildRoute(from, to, nx, ny, offsets[i], spread))
    })
  }

  const ordered = relations.map((_, index) => routes.get(index)).filter((route): route is Route => route !== undefined)
  const taken: Point[] = []
  const labels = new Map<number, Point>()
  relations.forEach((_, index) => {
    const route = routes.get(index)
    if (!route) return
    const label = labelFor(route, nodes, ordered, taken)
    labels.set(index, label)
    taken.push(label)
  })

  const edges: LayoutEdge[] = []
  relations.forEach((rel, index) => {
    const route = routes.get(index)
    const label = labels.get(index)
    if (!route || !label) return
    edges.push({
      key: `${rel.from}-${rel.to}-${index}`,
      from: rel.from,
      to: rel.to,
      label: rel.label,
      mutual: rel.mutual === true,
      d: route.d,
      lx: label.x,
      ly: label.y,
    })
  })

  let minX = 0
  let minY = 0
  let maxX = 1000
  let maxY = 640
  const include = (x: number, y: number) => {
    minX = Math.min(minX, x - 24)
    minY = Math.min(minY, y - 24)
    maxX = Math.max(maxX, x + 24)
    maxY = Math.max(maxY, y + 24)
  }
  for (const node of nodes) include(node.x, node.y)
  for (const route of routes.values()) for (const point of route.samples) include(point.x, point.y)
  for (const label of labels.values()) include(label.x, label.y)

  return { edges, viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}` }
}

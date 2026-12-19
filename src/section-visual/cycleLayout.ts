import { stronglyConnectedComponents } from '../visualization/geometry/graph'
import type { NewVisualSpec } from './parse-v2'

export type CycleSpec = Extract<NewVisualSpec, { type: 'cycle' }>

export type CycleBox = {
  id: string
  label: string
  detail?: string
  lines: string[]
  detailLines: string[]
  x: number
  y: number
  width: number
  height: number
  cx: number
  cy: number
  component: number
  layer: number
  tone?: 0 | 1 | 2
}

export type CycleEdgeLayout = {
  from: string
  to: string
  text: string | null
  polarity?: '+' | '-' | 'unknown'
  path: string
  kind: 'forward' | 'back' | 'side' | 'self' | 'ring' | 'lens'
  marker: 'positive' | 'negative' | 'neutral'
  labelX: number
  labelY: number
  labelWidth: number
  labelHeight: number
}

export type CycleLayout = {
  width: number
  height: number
  nodes: CycleBox[]
  edges: CycleEdgeLayout[]
  layout: 'ring' | 'lens' | 'layered'
  center?: {
    x: number
    y: number
    titleLines: string[]
    captionLines: string[]
  }
}

type Rect = { x: number; y: number; width: number; height: number }
type Point = { x: number; y: number }

const H_MARGIN = 28
const V_MARGIN = 24
const LAYER_GAP = 88
const COMPONENT_GAP = 30
const CELL_GAP = 26
const LABEL_MAX = 156
const DETAIL_MAX = 172
const LINE_HEIGHT = 16
const DETAIL_LINE_HEIGHT = 14
const LABEL_HEIGHT = 18
const CJK = /[\u1100-\u11ff\u2e80-\u9fff\ua960-\ua97f\uac00-\ud7af\uf900-\ufaff\ufe10-\ufe1f\ufe30-\ufe4f\uff00-\uffef]/

function isWide(char: string): boolean {
  return CJK.test(char)
}

function charWidth(char: string): number {
  return isWide(char) ? 12 : 6.4
}

function measure(text: string): number {
  let width = 0
  for (const char of text) width += charWidth(char)
  return width
}

function splitLong(token: string, maxWidth: number): string[] {
  const parts: string[] = []
  let part = ''
  for (const char of token) {
    if (part && measure(part + char) > maxWidth) {
      parts.push(part)
      part = char
    } else {
      part += char
    }
  }
  if (part) parts.push(part)
  return parts
}

function trimToWidth(text: string, maxWidth: number): string {
  let out = ''
  for (const char of text) {
    if (out.endsWith('…')) break
    if (measure(out + char) > maxWidth) return out + '…'
    out += char
  }
  return out
}

function wrap(text: string, maxWidth: number, maxLines: number): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return ['']
  const tokens: string[] = []
  let buffer = ''
  for (const char of normalized) {
    if (isWide(char) || char === ' ') {
      if (buffer) {
        tokens.push(buffer)
        buffer = ''
      }
      tokens.push(char)
    } else {
      buffer += char
    }
  }
  if (buffer) tokens.push(buffer)

  const lines: string[] = []
  let line = ''
  for (const token of tokens) {
    const pieces = token === ' ' || measure(token) <= maxWidth ? [token] : splitLong(token, maxWidth)
    for (const piece of pieces) {
      if (piece === ' ') {
        if (line && measure(line + ' ') <= maxWidth) line += ' '
        continue
      }
      if (line && measure(line + piece) > maxWidth) {
        lines.push(line)
        line = piece
      } else {
        line += piece
      }
    }
  }
  if (line) lines.push(line)
  if (!lines.length) lines.push('')
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  kept[maxLines - 1] = trimToWidth(kept[maxLines - 1], maxWidth)
  return kept
}

function makeBox(
  node: CycleSpec['nodes'][number],
  component: number,
  layer: number,
): CycleBox {
  const lines = wrap(node.label, LABEL_MAX, 4)
  const detailLines = node.detail ? wrap(node.detail, DETAIL_MAX, 2) : []
  const textWidth = Math.max(
    0,
    ...lines.map(measure),
    ...detailLines.map(measure),
  )
  const width = Math.max(72, Math.ceil(textWidth) + 24)
  const height = lines.length * LINE_HEIGHT + detailLines.length * DETAIL_LINE_HEIGHT + 20 + (detailLines.length ? 4 : 0)
  return {
    id: node.id,
    label: node.label,
    detail: node.detail,
    lines,
    detailLines,
    x: 0,
    y: 0,
    width,
    height,
    cx: 0,
    cy: 0,
    component,
    layer,
  }
}

function componentLevels(
  nodes: CycleSpec['nodes'],
  edges: CycleSpec['edges'],
  groups: string[][],
  componentOf: Map<string, number>,
): { levels: number[]; backEdges: number } {
  const nodeIndex = new Map(nodes.map((node, i) => [node.id, i]))
  const minimum = groups.map((group) => Math.min(...group.map((id) => nodeIndex.get(id) ?? 0)))
  const adjacency = groups.map(() => new Set<number>())
  const indegree = groups.map(() => 0)
  for (const edge of edges) {
    const a = componentOf.get(edge.from)
    const b = componentOf.get(edge.to)
    if (a === undefined || b === undefined || a === b) continue
    if (!adjacency[a].has(b)) {
      adjacency[a].add(b)
      indegree[b] += 1
    }
  }

  const available = groups.map((_, i) => i).filter((i) => indegree[i] === 0)
  const order: number[] = []
  while (available.length) {
    available.sort((a, b) => minimum[a] - minimum[b])
    const current = available.shift()!
    order.push(current)
    const next = [...adjacency[current]].sort((a, b) => minimum[a] - minimum[b])
    for (const target of next) {
      indegree[target] -= 1
      if (indegree[target] === 0) available.push(target)
    }
  }
  const levels = groups.map(() => 0)
  for (const current of order) {
    for (const target of adjacency[current]) {
      levels[target] = Math.max(levels[target], levels[current] + 1)
    }
  }
  const backEdges = edges.filter((edge) => {
    const a = componentOf.get(edge.from)
    const b = componentOf.get(edge.to)
    return a !== undefined && b !== undefined && levels[b] < levels[a]
  }).length
  return { levels, backEdges }
}

function grid(count: number): { columns: number; rows: number } {
  if (count <= 1) return { columns: 1, rows: 1 }
  if (count <= 4) return { columns: 2, rows: Math.ceil(count / 2) }
  if (count <= 9) return { columns: 3, rows: Math.ceil(count / 3) }
  const columns = Math.ceil(Math.sqrt(count))
  return { columns, rows: Math.ceil(count / columns) }
}

function cubicPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  }
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

const LABEL_PAD = 4

function labelBox(center: Point, width: number, height: number): Rect {
  return { x: center.x - width / 2, y: center.y - height / 2, width, height }
}

function placeLabel(
  desired: Point,
  width: number,
  height: number,
  occupied: Rect[],
  canvas: { width: number; height: number },
): Point {
  const clear = (rect: Rect) => !occupied.some((item) => overlaps(rect, item))
  const radii = [0, 16, 32, 48, 68, 90]
  for (const radius of radii) {
    const deltas =
      radius === 0
        ? [[0, 0]]
        : [
            [0, -radius],
            [0, radius],
            [-radius, 0],
            [radius, 0],
            [-radius, -radius / 2],
            [radius, -radius / 2],
            [-radius, radius / 2],
            [radius, radius / 2],
          ]
    for (const [dx, dy] of deltas) {
      const rect = labelBox({ x: desired.x + dx, y: desired.y + dy }, width, height)
      if (rect.x < LABEL_PAD || rect.y < LABEL_PAD) continue
      if (!clear(rect)) continue
      canvas.width = Math.max(canvas.width, Math.ceil(rect.x + rect.width + LABEL_PAD))
      canvas.height = Math.max(canvas.height, Math.ceil(rect.y + rect.height + LABEL_PAD))
      return { x: rect.x, y: rect.y }
    }
  }
  const rect = labelBox(
    {
      x: Math.max(LABEL_PAD + width / 2, desired.x),
      y: Math.max(LABEL_PAD + height / 2, desired.y),
    },
    width,
    height,
  )
  canvas.width = Math.max(canvas.width, Math.ceil(rect.x + rect.width + LABEL_PAD))
  canvas.height = Math.max(canvas.height, Math.ceil(rect.y + rect.height + LABEL_PAD))
  return { x: rect.x, y: rect.y }
}

function simpleCycleOrder(spec: CycleSpec): string[] | null {
  const count = spec.nodes.length
  if (count < 2 || spec.edges.length !== count) return null
  const next = new Map<string, string>()
  const incoming = new Map<string, number>()
  for (const edge of spec.edges) {
    if (edge.from === edge.to || next.has(edge.from)) return null
    next.set(edge.from, edge.to)
    incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1)
  }
  if (next.size !== count) return null
  for (const node of spec.nodes) {
    if (incoming.get(node.id) !== 1) return null
  }
  const order: string[] = []
  let current = spec.nodes[0].id
  for (let index = 0; index < count; index += 1) {
    order.push(current)
    const step = next.get(current)
    if (!step) return null
    current = step
  }
  return current === spec.nodes[0].id ? order : null
}

function ringText(edge: CycleSpec['edges'][number]): string | null {
  const mark = edge.polarity === 'unknown' ? '?' : edge.polarity
  const parts = [mark, edge.label].filter((part): part is string => Boolean(part))
  return parts.length ? parts.join(' ') : null
}

function textSize(text: string | null): { width: number; height: number } {
  if (!text) return { width: 0, height: 0 }
  return { width: Math.ceil(measure(text)), height: LABEL_HEIGHT }
}

function centerCopy(spec: CycleSpec, maxWidth: number) {
  const titleLines = wrap(spec.title, maxWidth, 3)
  const captionLines = spec.caption ? wrap(spec.caption, maxWidth, 3) : []
  const width = Math.max(1, ...titleLines.map(measure), ...captionLines.map((line) => measure(line)))
  const height = titleLines.length * 18 + (captionLines.length ? captionLines.length * 15 + 6 : 0)
  return { titleLines, captionLines, width, height }
}

function placeBox(box: CycleBox, x: number, y: number) {
  box.x = x
  box.y = y
  box.cx = x + box.width / 2
  box.cy = y + box.height / 2
}

function ringBoxes(spec: CycleSpec, order: string[]): CycleBox[] {
  return order.map((id, index) => {
    const box = makeBox(spec.nodes.find((node) => node.id === id)!, 0, 0)
    box.tone = (index % 2) as 0 | 1
    return box
  })
}

function cycleEdges(spec: CycleSpec, order: string[]): CycleSpec['edges'] {
  return order.map((from, index) => {
    const to = order[(index + 1) % order.length]
    return spec.edges.find((edge) => edge.from === from && edge.to === to)!
  })
}

function ringEdge(
  edge: CycleSpec['edges'][number],
  text: string | null,
  from: Point,
  to: Point,
  label: Point,
  size: { width: number; height: number },
): CycleEdgeLayout {
  return {
    from: edge.from,
    to: edge.to,
    text,
    polarity: edge.polarity,
    path: `M ${round(from.x)} ${round(from.y)} L ${round(to.x)} ${round(to.y)}`,
    kind: 'ring',
    marker: 'neutral',
    labelX: label.x,
    labelY: label.y,
    labelWidth: size.width,
    labelHeight: size.height || LABEL_HEIGHT,
  }
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

function rectBorder(box: CycleBox, toward: Point): Point {
  const dx = toward.x - box.cx
  const dy = toward.y - box.cy
  if (dx === 0 && dy === 0) return { x: box.cx, y: box.cy }
  const scale = Math.min(
    dx === 0 ? Infinity : box.width / 2 / Math.abs(dx),
    dy === 0 ? Infinity : box.height / 2 / Math.abs(dy),
  )
  return { x: box.cx + dx * scale, y: box.cy + dy * scale }
}

function layoutPair(spec: CycleSpec, order: string[]): CycleLayout {
  const boxes = ringBoxes(spec, order)
  const [left, right] = boxes
  const edges = cycleEdges(spec, order)
  const texts = edges.map(ringText)
  const sizes = texts.map(textSize)
  const gap = Math.max(112, sizes[0].width + 28, sizes[1].width + 28)
  const topPad = Math.max(20, sizes[0].height + 14)
  const row = Math.max(left.height, right.height)
  placeBox(left, 20, topPad + (row - left.height) / 2)
  placeBox(right, 20 + left.width + gap, topPad + (row - right.height) / 2)
  const yUpper = Math.min(left.y, right.y) + 12
  const yLower = Math.max(left.y + left.height, right.y + right.height) - 12
  const mid = (left.x + left.width + right.x) / 2
  const laid = [
    ringEdge(edges[0], texts[0], { x: left.x + left.width, y: yUpper }, { x: right.x, y: yUpper }, {
      x: mid - sizes[0].width / 2,
      y: yUpper - sizes[0].height - 6,
    }, sizes[0]),
    ringEdge(edges[1], texts[1], { x: right.x, y: yLower }, { x: left.x + left.width, y: yLower }, {
      x: mid - sizes[1].width / 2,
      y: yLower + 6,
    }, sizes[1]),
  ]
  return {
    width: Math.ceil(right.x + right.width + 20),
    height: Math.ceil(topPad + row + Math.max(20, sizes[1].height + 14)),
    nodes: boxes,
    edges: laid,
    layout: 'ring',
  }
}

function layoutRectangle(spec: CycleSpec, order: string[]): CycleLayout {
  const boxes = ringBoxes(spec, order)
  const [topLeft, topRight, bottomRight, bottomLeft] = boxes
  const edges = cycleEdges(spec, order)
  const texts = edges.map(ringText)
  const sizes = texts.map(textSize)
  const center = centerCopy(spec, 220)
  const hGap = Math.max(112, center.width + 40, sizes[0].width + 24, sizes[2].width + 24)
  const vGap = Math.max(92, center.height + 40)
  const leftCol = Math.max(topLeft.width, bottomLeft.width)
  const rightCol = Math.max(topRight.width, bottomRight.width)
  const topRow = Math.max(topLeft.height, topRight.height)
  const bottomRow = Math.max(bottomLeft.height, bottomRight.height)
  const leftPad = Math.max(20, sizes[3].width + 14)
  const rightPad = Math.max(20, sizes[1].width + 14)
  const topPad = 18
  const rightEdge = leftPad + leftCol + hGap + rightCol
  placeBox(topLeft, leftPad, topPad + (topRow - topLeft.height) / 2)
  placeBox(bottomLeft, leftPad, topPad + topRow + vGap + (bottomRow - bottomLeft.height) / 2)
  placeBox(topRight, rightEdge - topRight.width, topPad + (topRow - topRight.height) / 2)
  placeBox(bottomRight, rightEdge - bottomRight.width, topPad + topRow + vGap + (bottomRow - bottomRight.height) / 2)

  const yTop = (topLeft.cy + topRight.cy) / 2
  const yBottom = (bottomLeft.cy + bottomRight.cy) / 2
  const xLeft = leftPad + 16
  const xRight = rightEdge - 16
  const laid = [
    ringEdge(
      edges[0],
      texts[0],
      { x: topLeft.x + topLeft.width, y: yTop },
      { x: topRight.x, y: yTop },
      { x: (topLeft.x + topLeft.width + topRight.x) / 2 - sizes[0].width / 2, y: yTop - sizes[0].height - 7 },
      sizes[0],
    ),
    ringEdge(
      edges[1],
      texts[1],
      { x: xRight, y: topRight.y + topRight.height },
      { x: xRight, y: bottomRight.y },
      { x: rightEdge + 8, y: (topRight.y + topRight.height + bottomRight.y) / 2 - sizes[1].height / 2 },
      sizes[1],
    ),
    ringEdge(
      edges[2],
      texts[2],
      { x: bottomRight.x, y: yBottom },
      { x: bottomLeft.x + bottomLeft.width, y: yBottom },
      { x: (bottomRight.x + bottomLeft.x + bottomLeft.width) / 2 - sizes[2].width / 2, y: yBottom - sizes[2].height - 7 },
      sizes[2],
    ),
    ringEdge(
      edges[3],
      texts[3],
      { x: xLeft, y: bottomLeft.y },
      { x: xLeft, y: topLeft.y + topLeft.height },
      { x: leftPad - sizes[3].width - 8, y: (bottomLeft.y + topLeft.y + topLeft.height) / 2 - sizes[3].height / 2 },
      sizes[3],
    ),
  ]
  return {
    width: Math.ceil(rightEdge + rightPad),
    height: Math.ceil(topPad + topRow + vGap + bottomRow + 18),
    nodes: boxes,
    edges: laid,
    layout: 'ring',
    center: {
      x: leftPad + leftCol + hGap / 2,
      y: topPad + topRow + vGap / 2,
      titleLines: center.titleLines,
      captionLines: center.captionLines,
    },
  }
}

function layoutOrbit(spec: CycleSpec, order: string[]): CycleLayout {
  const boxes = ringBoxes(spec, order)
  const count = boxes.length
  const angles = boxes.map((_, index) => -Math.PI / 2 + (2 * Math.PI * index) / count)
  const center = centerCopy(spec, 200)
  let rx = Math.max(160, center.width)
  let ry = Math.max(120, center.height + 36)
  const separated = () => {
    for (let index = 0; index < count; index += 1) {
      const next = (index + 1) % count
      const dx = (Math.cos(angles[next]) - Math.cos(angles[index])) * rx
      const dy = (Math.sin(angles[next]) - Math.sin(angles[index])) * ry
      const tight =
        Math.abs(dx) < (boxes[index].width + boxes[next].width) / 2 + 40 &&
        Math.abs(dy) < (boxes[index].height + boxes[next].height) / 2 + 32
      if (tight) return false
      const reach = Math.hypot(Math.cos(angles[index]) * rx, Math.sin(angles[index]) * ry)
      const boxReach = Math.hypot(boxes[index].width, boxes[index].height) / 2
      if (reach < boxReach + Math.hypot(center.width, center.height) / 2 + 18) return false
    }
    return true
  }
  for (let step = 0; step < 16 && !separated(); step += 1) {
    rx *= 1.16
    ry *= 1.16
  }
  boxes.forEach((box, index) => {
    const cx = Math.cos(angles[index]) * rx
    const cy = Math.sin(angles[index]) * ry
    placeBox(box, cx - box.width / 2, cy - box.height / 2)
  })
  const edges = cycleEdges(spec, order)
  const texts = edges.map(ringText)
  const sizes = texts.map(textSize)
  const geometry = edges.map((edge, index) => {
    const from = boxes[index]
    const to = boxes[(index + 1) % count]
    const start = rectBorder(from, { x: to.cx, y: to.cy })
    const end = rectBorder(to, { x: from.cx, y: from.cy })
    const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
    let push = 14 + sizes[index].height / 2
    let label = { x: mid.x, y: mid.y }
    for (let step = 0; step < 8; step += 1) {
      const length = Math.hypot(mid.x, mid.y) || 1
      label = {
        x: mid.x + (mid.x / length) * push - sizes[index].width / 2,
        y: mid.y + (mid.y / length) * push - sizes[index].height / 2,
      }
      const rect = {
        x: label.x,
        y: label.y,
        width: Math.max(sizes[index].width, 1),
        height: Math.max(sizes[index].height, 1),
      }
      if (!boxes.some((box) => overlaps(rect, box))) break
      push += 18
    }
    return { edge, text: texts[index], size: sizes[index], start, end, label }
  })
  const bounds = [
    ...boxes,
    ...geometry.map((item) => ({
      x: item.label.x,
      y: item.label.y,
      width: item.size.width,
      height: item.size.height,
    })),
    { x: -center.width / 2, y: -center.height / 2, width: center.width, height: center.height },
  ]
  const minX = Math.min(...bounds.map((item) => item.x))
  const minY = Math.min(...bounds.map((item) => item.y))
  const maxX = Math.max(...bounds.map((item) => item.x + item.width))
  const maxY = Math.max(...bounds.map((item) => item.y + item.height))
  const dx = 16 - minX
  const dy = 16 - minY
  for (const box of boxes) placeBox(box, box.x + dx, box.y + dy)
  return {
    width: Math.ceil(maxX + dx + 16),
    height: Math.ceil(maxY + dy + 16),
    nodes: boxes,
    edges: geometry.map((item) =>
      ringEdge(
        item.edge,
        item.text,
        { x: item.start.x + dx, y: item.start.y + dy },
        { x: item.end.x + dx, y: item.end.y + dy },
        { x: item.label.x + dx, y: item.label.y + dy },
        item.size,
      ),
    ),
    layout: 'ring',
    center: {
      x: dx,
      y: dy,
      titleLines: center.titleLines,
      captionLines: center.captionLines,
    },
  }
}

type LensPattern = {
  left: string
  right: string
  feeder: string
  pairNode: string
  upper: CycleSpec['edges'][number]
  lower: CycleSpec['edges'][number]
  link: CycleSpec['edges'][number]
  loop: CycleSpec['edges'][number] | null
  intoPair: boolean
}

function lensPattern(spec: CycleSpec): LensPattern | null {
  if (spec.nodes.length !== 3) return null
  if (new Set(spec.nodes.map((node) => node.id)).size !== 3) return null

  const loops = spec.edges.filter((edge) => edge.from === edge.to)
  const links = spec.edges.filter((edge) => edge.from !== edge.to)
  if (loops.length > 1 || links.length !== 3) return null

  const grouped = new Map<string, CycleSpec['edges']>()
  for (const edge of links) {
    const key = [edge.from, edge.to].sort().join('\0')
    const list = grouped.get(key) ?? []
    list.push(edge)
    grouped.set(key, list)
  }
  if (grouped.size !== 2) return null
  const entries = [...grouped.entries()]
  const pairEntry = entries.find(([, list]) => list.length === 2)
  const singleEntry = entries.find(([, list]) => list.length === 1)
  if (!pairEntry || !singleEntry) return null

  const [a, b] = pairEntry[0].split('\0')
  const forward = pairEntry[1].find((edge) => edge.from === a && edge.to === b)
  const back = pairEntry[1].find((edge) => edge.from === b && edge.to === a)
  if (!forward || !back) return null

  const link = singleEntry[1][0]
  const pair = new Set([a, b])
  const outside = [link.from, link.to].find((id) => !pair.has(id))
  const pairNode = [link.from, link.to].find((id) => pair.has(id))
  if (!outside || !pairNode) return null
  if (loops.length === 1 && loops[0].from !== outside) return null

  const upper = spec.edges.find(
    (edge) => (edge.from === a && edge.to === b) || (edge.from === b && edge.to === a),
  )
  if (!upper) return null
  const left = upper.from
  const right = upper.to
  const lower = spec.edges.find((edge) => edge.from === right && edge.to === left)
  if (!lower) return null

  return {
    left,
    right,
    feeder: outside,
    pairNode,
    upper,
    lower,
    link,
    loop: loops[0] ?? null,
    intoPair: link.to === pairNode,
  }
}

function lensCenter(spec: CycleSpec, maxWidth: number) {
  const caption = spec.caption?.trim() ?? ''
  const source = caption || spec.title
  const limit = Math.min(maxWidth, 144)
  const full = source.replace(/\s+/g, ' ').trim()
  const lines = wrap(full, limit, 1)
  if (lines.length !== 1 || lines[0] !== full) return { titleLines: [] as string[], width: 0, height: 0 }
  return { titleLines: lines, width: measure(lines[0]), height: 18 }
}

function widenLensBox(box: CycleBox) {
  box.width = Math.max(box.width, 112)
  box.height = Math.max(box.height, 46)
}

function curve(from: Point, to: Point, bow: number): string {
  const c1 = { x: from.x + (to.x - from.x) * 0.28, y: from.y + bow }
  const c2 = { x: from.x + (to.x - from.x) * 0.72, y: to.y + bow }
  return `M ${round(from.x)} ${round(from.y)} C ${round(c1.x)} ${round(c1.y)}, ${round(c2.x)} ${round(c2.y)}, ${round(to.x)} ${round(to.y)}`
}

function lensEdge(
  edge: CycleSpec['edges'][number],
  text: string | null,
  path: string,
  label: Point,
  size: { width: number; height: number },
): CycleEdgeLayout {
  return {
    from: edge.from,
    to: edge.to,
    text,
    polarity: edge.polarity,
    path,
    kind: 'lens',
    marker: 'neutral',
    labelX: label.x,
    labelY: label.y,
    labelWidth: size.width,
    labelHeight: size.height || LABEL_HEIGHT,
  }
}

function layoutLens(spec: CycleSpec, pattern: LensPattern): CycleLayout {
  const byId = new Map(spec.nodes.map((node) => [node.id, node]))
  const left = makeBox(byId.get(pattern.left)!, 0, 0)
  const right = makeBox(byId.get(pattern.right)!, 0, 0)
  const feeder = makeBox(byId.get(pattern.feeder)!, 0, 0)
  widenLensBox(left)
  widenLensBox(right)
  widenLensBox(feeder)
  left.tone = 1
  right.tone = 1
  feeder.tone = 2

  const upperText = ringText(pattern.upper)
  const lowerText = ringText(pattern.lower)
  const linkText = ringText(pattern.link)
  const loopText = pattern.loop ? ringText(pattern.loop) : null
  const upperSize = textSize(upperText)
  const lowerSize = textSize(lowerText)
  const linkSize = textSize(linkText)
  const loopSize = textSize(loopText)
  const centerCopy = lensCenter(spec, 168)
  const bulge = 32
  const gap = Math.max(
    156,
    upperSize.width + 48,
    lowerSize.width + 48,
    centerCopy.width + 64,
    bulge + loopSize.width + 36,
  )
  const bow = Math.max(36, centerCopy.height + 20)
  const feederOnLeft = pattern.pairNode === pattern.left

  const leftPad = feederOnLeft
    ? Math.max(16, 24 + linkSize.width - left.width / 2, 8 + (feeder.width - left.width) / 2)
    : 20
  const rowH = Math.max(left.height, right.height)
  const cy = Math.max(upperSize.height, 0) + 18 + bow * 0.75
  const topPad = cy - rowH / 2
  placeBox(left, leftPad, topPad + (rowH - left.height) / 2)
  placeBox(right, leftPad + left.width + gap, topPad + (rowH - right.height) / 2)

  const anchor = feederOnLeft ? left : right
  const yUp = left.cy - 8
  const yDown = left.cy + 8
  const lowerPeak = yDown + bow * 0.75
  const lowerLabelY = lowerSize.height ? lowerPeak + 6 : lowerPeak
  const feederTop = Math.max(left.y + left.height, right.y + right.height, lowerLabelY + lowerSize.height + 8) + 52
  placeBox(feeder, anchor.cx - feeder.width / 2, feederTop)

  const upperLabel = {
    x: (left.x + left.width + right.x) / 2 - upperSize.width / 2,
    y: yUp - bow * 0.75 - upperSize.height - 6,
  }
  const lowerLabel = {
    x: (left.x + left.width + right.x) / 2 - lowerSize.width / 2,
    y: lowerLabelY,
  }
  const linkX = anchor.cx
  const linkMid = (anchor.y + anchor.height + feeder.y) / 2
  const linkLabel = {
    x: feederOnLeft ? linkX - 14 - linkSize.width : linkX + 14,
    y: linkMid - linkSize.height / 2,
  }
  const loopOnRight = feederOnLeft
  const loopEdgeX = loopOnRight ? feeder.x + feeder.width : feeder.x
  const loopSign = loopOnRight ? 1 : -1
  const loopY1 = feeder.y + feeder.height * 0.32
  const loopY2 = feeder.y + feeder.height * 0.74
  const loopLabel = {
    x: loopOnRight ? loopEdgeX + bulge + 8 : loopEdgeX - bulge - 8 - loopSize.width,
    y: (loopY1 + loopY2) / 2 - loopSize.height / 2,
  }

  const linkFrom = pattern.intoPair
    ? { x: linkX, y: feeder.y }
    : { x: linkX, y: anchor.y + anchor.height }
  const linkTo = pattern.intoPair
    ? { x: linkX, y: anchor.y + anchor.height }
    : { x: linkX, y: feeder.y }

  const edges = spec.edges.map((edge) => {
    if (edge === pattern.upper) {
      return lensEdge(
        edge,
        upperText,
        curve({ x: left.x + left.width, y: yUp }, { x: right.x, y: yUp }, -bow),
        upperLabel,
        upperSize,
      )
    }
    if (edge === pattern.lower) {
      return lensEdge(
        edge,
        lowerText,
        curve({ x: right.x, y: yDown }, { x: left.x + left.width, y: yDown }, bow),
        lowerLabel,
        lowerSize,
      )
    }
    if (edge === pattern.link) {
      return lensEdge(
        edge,
        linkText,
        `M ${round(linkFrom.x)} ${round(linkFrom.y)} L ${round(linkTo.x)} ${round(linkTo.y)}`,
        linkLabel,
        linkSize,
      )
    }
    return lensEdge(
      edge,
      loopText,
      `M ${round(loopEdgeX)} ${round(loopY1)} C ${round(loopEdgeX + loopSign * bulge)} ${round(loopY1 - 10)}, ${round(loopEdgeX + loopSign * (bulge + 2))} ${round(loopY2 + 12)}, ${round(loopEdgeX)} ${round(loopY2)}`,
      loopLabel,
      loopSize,
    )
  })

  const bounds = [
    left,
    right,
    feeder,
    ...edges.map((edge) => ({
      x: edge.labelX,
      y: edge.labelY,
      width: edge.labelWidth,
      height: edge.labelHeight,
    })),
    ...(centerCopy.titleLines.length
      ? [{ x: left.x + left.width + gap / 2 - centerCopy.width / 2, y: cy - centerCopy.height / 2, width: centerCopy.width, height: centerCopy.height }]
      : []),
  ]
  const width = Math.max(...bounds.map((item) => item.x + item.width)) + 16
  const height = Math.max(...bounds.map((item) => item.y + item.height)) + 16
  return {
    width: Math.ceil(width),
    height: Math.ceil(height),
    nodes: spec.nodes.map((node) => (node.id === left.id ? left : node.id === right.id ? right : feeder)),
    edges,
    layout: 'lens',
    center: centerCopy.titleLines.length
      ? {
          x: left.x + left.width + gap / 2,
          y: cy,
          titleLines: centerCopy.titleLines,
          captionLines: [],
        }
      : undefined,
  }
}

function layerMargins(spec: CycleSpec, componentOf: Map<string, number>, levels: number[]) {
  let rise = 0
  let drop = 0
  const parallels = new Map<string, number>()
  const selfCount = new Map<string, number>()
  for (const edge of spec.edges) {
    if (edge.from === edge.to) {
      const index = selfCount.get(edge.from) ?? 0
      selfCount.set(edge.from, index + 1)
      rise = Math.max(rise, 56 + index * 13 + LABEL_HEIGHT)
      continue
    }
    const fromLevel = levels[componentOf.get(edge.from)!]
    const toLevel = levels[componentOf.get(edge.to)!]
    if (fromLevel === undefined || fromLevel !== toLevel) continue
    const reverse = spec.edges.some((other) => other !== edge && other.from === edge.to && other.to === edge.from)
    const parallelKey = `${edge.from}\u0000${edge.to}`
    const parallelIndex = parallels.get(parallelKey) ?? 0
    parallels.set(parallelKey, parallelIndex + 1)
    const pairOffset = reverse ? 18 + parallelIndex * 13 : parallelIndex * 11
    const need = Math.ceil((36 + pairOffset + parallelIndex * 10) * 0.75) + LABEL_HEIGHT + 8
    if (edge.from < edge.to) rise = Math.max(rise, need)
    else drop = Math.max(drop, need)
  }
  return { rise, drop }
}

function layoutLayered(spec: CycleSpec): CycleLayout {
  const { groups, componentOf } = stronglyConnectedComponents(spec.nodes, spec.edges)
  const { levels, backEdges } = componentLevels(spec.nodes, spec.edges, groups, componentOf)
  const lanes = Math.min(backEdges, 8)
  const margins = layerMargins(spec, componentOf, levels)
  const topPad = V_MARGIN + Math.max(lanes * 16 + 16, margins.rise)
  const bottomPad = Math.max(V_MARGIN, margins.drop)
  const widestEdge = Math.max(
    0,
    ...spec.edges.map((edge) => {
      const parts = [edge.label, edge.polarity === 'unknown' ? '?' : edge.polarity].filter(Boolean) as string[]
      return parts.length ? Math.ceil(measure(parts.join(' '))) + 12 : 0
    }),
  )
  const sidePad = groups.some((group) => group.length > 2) ? Math.max(H_MARGIN, widestEdge + 18) : H_MARGIN

  const boxes = new Map<string, CycleBox>()
  const componentBoxes: CycleBox[][] = groups.map(() => [])
  for (const node of spec.nodes) {
    const component = componentOf.get(node.id)!
    const box = makeBox(node, component, levels[component])
    boxes.set(node.id, box)
    componentBoxes[component].push(box)
  }

  const componentSizes = componentBoxes.map((list) => {
    const { columns, rows } = grid(list.length)
    const cellWidth = Math.max(...list.map((box) => box.width)) + CELL_GAP
    const rowGap = rows > 1 ? 64 : CELL_GAP
    const cellHeight = Math.max(...list.map((box) => box.height)) + rowGap
    return {
      columns,
      rows,
      cellWidth,
      cellHeight,
      width: columns * cellWidth - CELL_GAP,
      height: rows * cellHeight - rowGap,
    }
  })

  const maximumLevel = Math.max(0, ...levels)
  const layerComponents: number[][] = Array.from({ length: maximumLevel + 1 }, () => [])
  groups.forEach((_, i) => layerComponents[levels[i]].push(i))
  const minimum = groups.map((group) => Math.min(...group.map((id) => spec.nodes.findIndex((node) => node.id === id))))
  layerComponents.forEach((list) => list.sort((a, b) => minimum[a] - minimum[b]))

  const layerWidths = layerComponents.map((list) => Math.max(0, ...list.map((i) => componentSizes[i].width)))
  const layerHeights = layerComponents.map((list) =>
    list.reduce((sum, i) => sum + componentSizes[i].height, 0) + Math.max(0, list.length - 1) * COMPONENT_GAP,
  )
  const tallest = Math.max(0, ...layerHeights)
  const canvas = {
    width: Math.max(220, sidePad * 2 + layerWidths.reduce((sum, value) => sum + value, 0) + Math.max(0, layerWidths.length - 1) * LAYER_GAP),
    height: Math.max(160, topPad + tallest + bottomPad),
  }

  let cursorX = sidePad
  layerComponents.forEach((list, layer) => {
    let cursorY = topPad + (tallest - layerHeights[layer]) / 2
    for (const component of list) {
      const size = componentSizes[component]
      const offsetX = cursorX + (layerWidths[layer] - size.width) / 2
      const offsetY = cursorY
      componentBoxes[component].forEach((box, index) => {
        const column = index % size.columns
        const row = Math.floor(index / size.columns)
        box.x = offsetX + column * size.cellWidth + (size.cellWidth - CELL_GAP - box.width) / 2
        box.y = offsetY + row * size.cellHeight + (size.cellHeight - CELL_GAP - box.height) / 2
        box.cx = box.x + box.width / 2
        box.cy = box.y + box.height / 2
      })
      cursorY += size.height + COMPONENT_GAP
    }
    cursorX += layerWidths[layer] + LAYER_GAP
  })

  const occupied: Rect[] = [...boxes.values()].map((box) => ({
    x: box.x - 4,
    y: box.y - 4,
    width: box.width + 8,
    height: box.height + 8,
  }))
  const selfLoops = new Map<string, number>()
  const parallels = new Map<string, number>()
  const key = (a: string, b: string) => `${a}\u0000${b}`

  const edges: CycleEdgeLayout[] = spec.edges.map((edge) => {
    const from = boxes.get(edge.from)!
    const to = boxes.get(edge.to)!
    const polarity = edge.polarity
    const marker = polarity === '+' ? 'positive' : polarity === '-' ? 'negative' : 'neutral'
    const textParts = [edge.label, polarity === 'unknown' ? '?' : polarity].filter(Boolean) as string[]
    const text = textParts.length ? textParts.join(' ') : null
    const labelWidth = text ? Math.ceil(measure(text)) + 12 : 0
    const labelHeight = LABEL_HEIGHT

    if (edge.from === edge.to) {
      const index = selfLoops.get(edge.from) ?? 0
      selfLoops.set(edge.from, index + 1)
      const spread = 14 + index * 12
      const lift = 44 + index * 13
      const path = `M ${from.cx - 10} ${from.y} C ${from.cx - 26 - spread} ${from.y - lift}, ${from.cx + 26 + spread} ${from.y - lift}, ${from.cx + 10} ${from.y}`
      const point = placeLabel(
        { x: from.cx, y: from.y - lift - 2 },
        labelWidth || 1,
        labelHeight,
        occupied,
        canvas,
      )
      if (text) occupied.push({ x: point.x, y: point.y, width: labelWidth, height: labelHeight })
      return {
        from: edge.from,
        to: edge.to,
        text,
        polarity,
        path,
        kind: 'self',
        marker,
        labelX: point.x,
        labelY: point.y,
        labelWidth,
        labelHeight,
      }
    }

    const reverse = spec.edges.some((other) => other !== edge && other.from === edge.to && other.to === edge.from)
    const direction = edge.from < edge.to ? 1 : -1
    const parallelKey = key(edge.from, edge.to)
    const parallelIndex = parallels.get(parallelKey) ?? 0
    parallels.set(parallelKey, parallelIndex + 1)
    const pairOffset = reverse ? 18 + parallelIndex * 13 : parallelIndex * 11

    const sameLayer = from.layer === to.layer
    const backward = to.layer < from.layer

    if (sameLayer) {
      const dx = to.cx - from.cx
      const dy = to.cy - from.cy
      const stacked = Math.abs(dx) < 36 && Math.abs(dy) > from.height * 0.6
      if (stacked) {
        const downward = dy > 0
        const peers = [...boxes.values()].filter((box) => box.component === from.component)
        const midX = (Math.min(...peers.map((box) => box.cx)) + Math.max(...peers.map((box) => box.cx))) / 2
        const outward = from.cx <= midX + 1 ? -1 : 1
        const lineShift = outward * (14 + parallelIndex * 8)
        const p0 = { x: from.cx + lineShift, y: downward ? from.y + from.height : from.y }
        const p3 = { x: to.cx + lineShift, y: downward ? to.y : to.y + to.height }
        const path = `M ${round(p0.x)} ${round(p0.y)} L ${round(p3.x)} ${round(p3.y)}`
        const along = direction > 0 ? 0.68 : 0.32
        const outerEdge = outward < 0 ? Math.min(from.x, to.x) : Math.max(from.x + from.width, to.x + to.width)
        const middle = {
          x: outerEdge + outward * ((labelWidth || 1) / 2 + 10),
          y: p0.y + (p3.y - p0.y) * along,
        }
        const point = placeLabel(middle, labelWidth || 1, labelHeight, occupied, canvas)
        if (text) occupied.push({ x: point.x, y: point.y, width: labelWidth, height: labelHeight })
        return {
          from: edge.from,
          to: edge.to,
          text,
          polarity,
          path,
          kind: 'side',
          marker,
          labelX: point.x,
          labelY: point.y,
          labelWidth,
          labelHeight,
        }
      }
      const above = Math.abs(dy) > 28 ? dy < 0 : direction > 0
      const p0 = { x: from.cx, y: above ? from.y : from.y + from.height }
      const p3 = { x: to.cx, y: above ? to.y : to.y + to.height }
      const bend = (above ? -1 : 1) * (36 + pairOffset + parallelIndex * 10)
      const p1 = { x: p0.x, y: p0.y + bend }
      const p2 = { x: p3.x, y: p3.y + bend }
      const path = `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`
      const middle = cubicPoint(p0, p1, p2, p3, 0.5)
      const point = placeLabel(middle, labelWidth || 1, labelHeight, occupied, canvas)
      if (text) occupied.push({ x: point.x, y: point.y, width: labelWidth, height: labelHeight })
      return {
        from: edge.from,
        to: edge.to,
        text,
        polarity,
        path,
        kind: 'side',
        marker,
        labelX: point.x,
        labelY: point.y,
        labelWidth,
        labelHeight,
      }
    }

    if (backward) {
      const lane = Math.min(lanes - 1, parallelIndex + (reverse ? 1 : 0))
      const laneY = topPad - 16 - Math.max(0, lane) * 16
      const p0 = { x: from.cx, y: from.y }
      const p3 = { x: to.cx, y: to.y }
      const p1 = { x: from.cx, y: laneY }
      const p2 = { x: to.cx, y: laneY }
      const path = `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`
      const middle = cubicPoint(p0, p1, p2, p3, 0.5)
      const point = placeLabel(middle, labelWidth || 1, labelHeight, occupied, canvas)
      if (text) occupied.push({ x: point.x, y: point.y, width: labelWidth, height: labelHeight })
      return {
        from: edge.from,
        to: edge.to,
        text,
        polarity,
        path,
        kind: 'back',
        marker,
        labelX: point.x,
        labelY: point.y,
        labelWidth,
        labelHeight,
      }
    }

    const rightward = to.cx >= from.cx
    const p0 = { x: rightward ? from.x + from.width : from.x, y: from.cy }
    const p3 = { x: rightward ? to.x : to.x + to.width, y: to.cy }
    const offset = direction * (12 + pairOffset)
    const p1 = { x: p0.x + (p3.x - p0.x) * 0.35, y: p0.y + offset }
    const p2 = { x: p0.x + (p3.x - p0.x) * 0.65, y: p3.y + offset }
    const path = `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`
    const middle = cubicPoint(p0, p1, p2, p3, 0.5)
    const point = placeLabel(middle, labelWidth || 1, labelHeight, occupied, canvas)
    if (text) occupied.push({ x: point.x, y: point.y, width: labelWidth, height: labelHeight })
    return {
      from: edge.from,
      to: edge.to,
      text,
      polarity,
      path,
      kind: 'forward',
      marker,
      labelX: point.x,
      labelY: point.y,
      labelWidth,
      labelHeight,
    }
  })

  return { width: canvas.width, height: canvas.height, nodes: [...boxes.values()], edges, layout: 'layered' }
}

export function layoutCycle(spec: CycleSpec): CycleLayout {
  const order = simpleCycleOrder(spec)
  if (order) {
    if (order.length === 2) return layoutPair(spec, order)
    if (order.length === 4) return layoutRectangle(spec, order)
    return layoutOrbit(spec, order)
  }
  const lens = lensPattern(spec)
  if (lens) return layoutLens(spec, lens)
  return layoutLayered(spec)
}

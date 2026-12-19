// @vitest-environment node
import { describe, expect, it } from 'vitest'
import fixture from '../../docs/design/business-process/examples/order-process.v1.json'
import { layoutProcess } from '../process/layout'
import { rankNodes } from '../process/layout/ranks'
import type { Edge, Node, ProcessDocumentV1, ProcessModelV1 } from '../process/types'

const fresh = () => structuredClone(fixture) as ProcessDocumentV1

describe('process swimlane layout', () => {
  it.each(['top-down', 'left-right'] as const)('routes the entire synthetic order graph %s', orientation => {
    const { model } = fresh()
    const layout = layoutProcess(model, { orientation })
    expect(layout.fallback, JSON.stringify(layout.diagnostics)).toBe(false)
    expect(layoutProcess(model, { orientation })).toEqual(layout)
    expect(JSON.parse(JSON.stringify(layout))).toEqual(layout)
    expect(layout.shapes.map(shape => shape.elementRef.id).sort()).toEqual(
      model.nodes.filter(node => node.graphId === model.rootGraphId).map(node => node.id).sort(),
    )
    expect(layout.routes.map(route => route.edgeId).sort()).toEqual(
      model.edges.filter(edge => edge.graphId === model.rootGraphId).map(edge => edge.id).sort(),
    )
    expect(layout.lanes.map(lane => lane.laneId)).toEqual(model.lanes.map(lane => lane.id))
    expect(layout.pools.map(pool => pool.participantId)).toEqual(['org', 'external'])
    expect(layout.routes.find(route => route.edgeId === 'e11')?.markerKind).toBe('exception')
    expect(layout.routes.find(route => route.edgeId === 'e8')?.classification).toBe('feedback')
    expect(layout.routes.filter(route => route.kind === 'message')).toHaveLength(2)
    const shapeById = new Map(layout.shapes.map(shape => [shape.elementRef.id, shape]))
    for (const route of layout.routes) {
      const from = shapeById.get(route.edge.from)!
      const to = shapeById.get(route.edge.to)!
      expect(route.points[0]).toEqual(from.ports.find(port => port.edgeId === route.edgeId && port.role === 'start')?.point)
      expect(route.points.at(-1)).toEqual(to.ports.find(port => port.edgeId === route.edgeId && port.role === 'end')?.point)
      for (let i = 0; i < route.points.length; i += 1) {
        const point = route.points[i]
        expect(point.x).toBeGreaterThanOrEqual(layout.extent.x)
        expect(point.x).toBeLessThanOrEqual(layout.extent.x + layout.extent.width)
        expect(point.y).toBeGreaterThanOrEqual(layout.extent.y)
        expect(point.y).toBeLessThanOrEqual(layout.extent.y + layout.extent.height)
        if (!i) continue
        const previous = route.points[i - 1]
        expect(point.x === previous.x || point.y === previous.y).toBe(true)
        for (const obstacle of layout.shapes) {
          if (obstacle === from || obstacle === to) continue
          const { x, y, width, height } = obstacle.bounds
          const crossed = point.x === previous.x
            ? x < point.x && point.x < x + width && Math.max(point.y, previous.y) > y && Math.min(point.y, previous.y) < y + height
            : y < point.y && point.y < y + height && Math.max(point.x, previous.x) > x && Math.min(point.x, previous.x) < x + width
          if (obstacle.token === 'task' || obstacle.token === 'subprocess' || obstacle.token === 'unknown') {
            expect(crossed, `${route.edgeId} crosses ${obstacle.elementRef.id}`).toBe(false)
          }
        }
      }
    }
  })

  it('keeps self-loops and represents AND and OR gateways in their own graph', () => {
    const { model } = fresh()
    model.nodes.push(
      { id: 'and', label: 'Parallel', laneId: 'system', graphId: 'detail', kind: 'gateway', gateway: 'and', direction: 'split' },
      { id: 'or', label: 'Optional', laneId: 'system', graphId: 'detail', kind: 'gateway', gateway: 'or', direction: 'join' },
    )
    model.edges.push(
      { id: 'and-or', label: 'Branch', graphId: 'detail', kind: 'sequence', from: 'and', to: 'or' },
      { id: 'or-or', label: 'Repeat', graphId: 'detail', kind: 'sequence', from: 'or', to: 'or' },
    )
    const layout = layoutProcess(model, { graphId: 'detail' })
    expect(layout.fallback, JSON.stringify(layout.diagnostics)).toBe(false)
    expect(layout.shapes.map(shape => shape.elementRef.id).sort()).toEqual(['and', 'detail-task', 'or'])
    expect(layout.shapes.filter(shape => shape.token === 'diamond')).toHaveLength(2)
    expect(layout.routes.find(route => route.edgeId === 'or-or')?.classification).toBe('self')
  })

  it('keeps a side handoff on the sender row and continues a message on the next row', () => {
    const task = (id: string): Node => ({
      id, label: id, graphId: 'g', laneId: 'lane', kind: 'task', execution: 'human', purpose: 'work',
    })
    const sequence = (id: string, from: string, to: string): Edge => ({
      id, label: id, graphId: 'g', from, to, kind: 'sequence',
    })
    const message = (id: string, from: string, to: string): Edge => ({
      id, label: id, graphId: 'g', from, to, kind: 'message',
    })
    const nodes = ['register', 'assign', 'choose', 'show', 'order', 'invoice', 'lines', 'done'].map(task)
    const edges = [
      sequence('next', 'register', 'choose'),
      message('assign', 'register', 'assign'),
      message('catalog', 'choose', 'show'),
      message('chosen', 'show', 'order'),
      message('ask', 'order', 'invoice'),
      sequence('detail', 'invoice', 'lines'),
      message('notice', 'lines', 'done'),
    ]
    const rank = rankNodes(nodes, edges)
    expect(Object.fromEntries(rank)).toEqual({
      register: 0, assign: 0, choose: 1, show: 2, order: 3, invoice: 4, lines: 5, done: 6,
    })
  })

  it('leaves sequence ranks unchanged when messages cycle', () => {
    const task = (id: string): Node => ({
      id, label: id, graphId: 'g', laneId: 'lane', kind: 'task', execution: 'human', purpose: 'work',
    })
    const rank = rankNodes(
      [task('lookup'), task('outside'), task('finish')],
      [
        { id: 'on', label: 'on', graphId: 'g', from: 'lookup', to: 'finish', kind: 'sequence' },
        { id: 'ask', label: 'ask', graphId: 'g', from: 'lookup', to: 'outside', kind: 'message' },
        { id: 'back', label: 'back', graphId: 'g', from: 'outside', to: 'lookup', kind: 'message' },
      ],
    )
    expect(rank.get('lookup')).toBe(0)
    expect(rank.get('finish')).toBe(1)
    expect(rank.get('outside')).toBe(0)
  })

  it('omits the repeated pool header when each role has one lane', () => {
    const task = (id: string, laneId: string): Node => ({
      id, label: id, graphId: 'g', laneId, kind: 'task', execution: 'human', purpose: 'work',
    })
    const model: ProcessModelV1 = {
      schemaVersion: 1,
      identity: { namespace: 'demo', id: 'columns', revision: '1' },
      title: 'columns',
      basis: 'illustrative',
      scope: { description: 'one lane per role' },
      rootGraphId: 'g',
      participants: [
        { id: 'a', label: '顧客', kind: 'role' },
        { id: 'b', label: '販売', kind: 'system' },
      ],
      lanes: [
        { id: 'la', label: '顧客', participantId: 'a' },
        { id: 'lb', label: '販売', participantId: 'b' },
      ],
      graphs: [{ id: 'g', label: 'g', completeness: 'partial' }],
      nodes: [task('register', 'la'), task('invoice', 'lb')],
      edges: [{ id: 'ask', label: '購入依頼', graphId: 'g', from: 'register', to: 'invoice', kind: 'message' }],
      dataObjects: [], touchpoints: [], rules: [], evidence: [],
    }
    const layout = layoutProcess(model)
    expect(layout.fallback).toBe(false)
    expect(layout.pools).toEqual([])
    expect(layout.lanes.map(lane => lane.label)).toEqual(['顧客', '販売'])
    const register = layout.shapes.find(shape => shape.node.id === 'register')!
    const invoice = layout.shapes.find(shape => shape.node.id === 'invoice')!
    expect(invoice.bounds.y).toBeGreaterThan(register.bounds.y)
    const arrival = invoice.ports.find(port => port.role === 'end')!
    const departure = register.ports.find(port => port.role === 'start')!
    expect(arrival.point.x).toBeCloseTo(invoice.bounds.x + invoice.bounds.width / 2)
    expect(departure.point.x).toBeCloseTo(register.bounds.x + register.bounds.width / 2)
  })

  it('draws a same-row handoff straight across an empty lane', () => {
    const task = (id: string, laneId: string): Node => ({
      id, label: id, graphId: 'g', laneId, kind: 'task', execution: 'human', purpose: 'work',
    })
    const model: ProcessModelV1 = {
      schemaVersion: 1,
      identity: { namespace: 'demo', id: 'side', revision: '1' },
      title: 'side',
      basis: 'illustrative',
      scope: { description: 'same row handoff' },
      rootGraphId: 'g',
      participants: [
        { id: 'a', label: '顧客', kind: 'role' },
        { id: 'b', label: '販売', kind: 'system' },
        { id: 'c', label: '担当', kind: 'role' },
      ],
      lanes: [
        { id: 'la', label: '顧客', participantId: 'a' },
        { id: 'lb', label: '販売', participantId: 'b' },
        { id: 'lc', label: '担当', participantId: 'c' },
      ],
      graphs: [{ id: 'g', label: 'g', completeness: 'partial' }],
      nodes: [task('register', 'la'), task('assign', 'lc'), task('choose', 'la')],
      edges: [
        { id: 'next', label: '次へ', graphId: 'g', from: 'register', to: 'choose', kind: 'sequence' },
        { id: 'handoff', label: '担当の割当', graphId: 'g', from: 'register', to: 'assign', kind: 'message' },
      ],
      dataObjects: [], touchpoints: [], rules: [], evidence: [],
    }
    const layout = layoutProcess(model)
    expect(layout.fallback, JSON.stringify(layout.diagnostics)).toBe(false)
    const handoff = layout.routes.find(route => route.edgeId === 'handoff')!
    expect(new Set(handoff.points.map(point => point.y)).size).toBe(1)
    const next = layout.routes.find(route => route.edgeId === 'next')!
    expect(new Set(next.points.map(point => point.x)).size).toBe(1)
    const register = layout.shapes.find(shape => shape.node.id === 'register')!
    const assign = layout.shapes.find(shape => shape.node.id === 'assign')!
    expect(Math.abs(register.bounds.y - assign.bounds.y)).toBeLessThan(2)
  })
})

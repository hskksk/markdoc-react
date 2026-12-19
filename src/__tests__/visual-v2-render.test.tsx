import { renderToStaticMarkup } from 'react-dom/server'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MarkdocView } from '../index'
import { parseVisualSpec } from '../server'
import { layoutCycle } from '../section-visual/cycleLayout'
import { VisualV2View } from '../section-visual/VisualV2View'
import { VALID_V2_FIXTURES } from '../section-visual/fixtures'
import type { NewVisualSpec } from '../section-visual/parse-v2'

function fixture(name: string): NewVisualSpec {
  const found = VALID_V2_FIXTURES.find((item) => item.name === name)
  if (!found) throw new Error(`missing fixture ${name}`)
  return found.spec
}

function overlap(a: { x: number; y: number; width: number; height: number }, b: typeof a) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

describe('cycle layout', () => {
  const spec = fixture('cycle-self-loop-bidirectional-japanese') as Extract<NewVisualSpec, { type: 'cycle' }>

  it('keeps independent nodes in the same layer apart', () => {
    const layout = layoutCycle({
      type: 'cycle',
      title: 'Independent',
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
      edges: [{ from: 'a', to: 'b' }],
    })
    const a = layout.nodes.find((node) => node.id === 'a')!
    const b = layout.nodes.find((node) => node.id === 'b')!
    expect(overlap(a, b)).toBe(false)
    expect(a.x).not.toBe(b.x)
  })

  it('routes self-loops and bidirectional pairs separately', () => {
    const layout = layoutCycle(spec)
    const loops = layout.edges.filter((edge) => edge.kind === 'self')
    expect(loops.length).toBe(1)
    const rainToSoil = layout.edges.find((edge) => edge.from === 'rain' && edge.to === 'soil')!
    const soilToRain = layout.edges.find((edge) => edge.from === 'soil' && edge.to === 'rain')!
    expect(rainToSoil.kind).toBe('side')
    expect(soilToRain.kind).toBe('side')
    expect(rainToSoil.path).not.toBe(soilToRain.path)
    expect(layout.edges.filter((edge) => edge.from === 'rain' && edge.to === 'soil').length).toBe(2)
  })

  it('wraps long Japanese labels and keeps boxes inside the canvas', () => {
    const layout = layoutCycle(spec)
    const long = layout.nodes.find((node) => node.id === 'growth')!
    expect(long.lines.length).toBeGreaterThan(1)
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.y).toBeGreaterThanOrEqual(0)
      expect(node.x + node.width).toBeLessThanOrEqual(layout.width)
      expect(node.y + node.height).toBeLessThanOrEqual(layout.height)
    }
  })

  it('is deterministic', () => {
    expect(JSON.stringify(layoutCycle(spec))).toBe(JSON.stringify(layoutCycle(spec)))
  })

  it('labels every drawn edge including self-loops', () => {
    const layout = layoutCycle(spec)
    for (const edge of layout.edges) {
      expect(edge.text).toBeTruthy()
      expect(edge.labelWidth).toBeGreaterThan(0)
    }
  })

  it('keeps a four-step Japanese cycle from stacking edge labels', () => {
    const layout = layoutCycle({
      type: 'cycle',
      title: '好循環（仮説）',
      caption: '観測した因果ではない',
      nodes: [
        { id: 'catalog', label: '充実したカタログ', detail: 'Track' },
        { id: 'purchase', label: '購入', detail: '購入の申込' },
        { id: 'invoice', label: '請求', detail: 'Invoice' },
        { id: 'lines', label: '請求明細', detail: 'InvoiceLine' },
      ],
      edges: [
        { from: 'catalog', to: 'purchase', label: '購入が増える', polarity: '+' },
        { from: 'purchase', to: 'invoice', label: '請求が残る', polarity: '+' },
        { from: 'invoice', to: 'lines', label: '明細が増える', polarity: '+' },
        { from: 'lines', to: 'catalog', label: '曲追加の根拠', polarity: '+' },
      ],
    })
    const byId = Object.fromEntries(layout.nodes.map((node) => [node.id, node]))
    expect(layout.layout).toBe('ring')
    expect(byId.catalog.cx).toBeLessThan(byId.purchase.cx)
    expect(byId.lines.cx).toBeLessThan(byId.invoice.cx)
    expect(byId.catalog.cy).toBeLessThan(byId.lines.cy)
    expect(byId.purchase.cy).toBeLessThan(byId.invoice.cy)
    expect(byId.catalog.cy).toBeCloseTo(byId.purchase.cy, 0)
    expect(byId.lines.cy).toBeCloseTo(byId.invoice.cy, 0)
    const top = layout.edges.find((edge) => edge.from === 'catalog')!
    expect(top.kind).toBe('ring')
    expect(top.text).toBe('+ 購入が増える')
    expect(top.path.startsWith('M ')).toBe(true)
    expect(top.path).not.toContain('C ')
    expect(top.labelY + top.labelHeight).toBeLessThanOrEqual(byId.catalog.cy)
    const right = layout.edges.find((edge) => edge.from === 'purchase')!
    expect(right.labelX).toBeGreaterThanOrEqual(byId.purchase.x + byId.purchase.width)
    expect(layout.center?.titleLines.join('')).toContain('好循環')
    expect(layout.center?.captionLines.join('')).toContain('観測した因果ではない')
    const labels = layout.edges.map((edge) => ({
      x: edge.labelX,
      y: edge.labelY,
      width: edge.labelWidth,
      height: edge.labelHeight,
    }))
    const center = layout.center!
    const centerBox = {
      x: center.x - 80,
      y: center.y - 24,
      width: 160,
      height: 48,
    }
    for (const label of labels) {
      expect(label.x).toBeGreaterThanOrEqual(-0.5)
      expect(label.y).toBeGreaterThanOrEqual(-0.5)
      expect(label.x + label.width).toBeLessThanOrEqual(layout.width + 0.5)
      expect(label.y + label.height).toBeLessThanOrEqual(layout.height + 0.5)
      for (const node of layout.nodes) expect(overlap(label, node)).toBe(false)
      expect(overlap(label, centerBox)).toBe(false)
    }
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) expect(overlap(labels[i], labels[j])).toBe(false)
    }
    for (const node of layout.nodes) expect(overlap(node, centerBox)).toBe(false)
  })

  it('draws other simple cycles as a ring and leaves branches layered', () => {
    const triangle = layoutCycle({
      type: 'cycle',
      title: '三つの循環',
      nodes: [
        { id: 'a', label: '需要' },
        { id: 'b', label: '供給' },
        { id: 'c', label: '価格' },
      ],
      edges: [
        { from: 'a', to: 'b', label: '増やす', polarity: '+' },
        { from: 'b', to: 'c', label: '下げる', polarity: '-' },
        { from: 'c', to: 'a', label: '抑える', polarity: '-' },
      ],
    })
    expect(triangle.layout).toBe('ring')
    expect(triangle.edges.every((edge) => edge.kind === 'ring')).toBe(true)
    expect(triangle.center).toBeTruthy()
    const five = layoutCycle({
      type: 'cycle',
      title: '五つの循環',
      nodes: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, label: id.toUpperCase() })),
      edges: [
        { from: 'a', to: 'b', polarity: '+' },
        { from: 'b', to: 'c', polarity: '+' },
        { from: 'c', to: 'd', polarity: '+' },
        { from: 'd', to: 'e', polarity: '+' },
        { from: 'e', to: 'a', polarity: '+' },
      ],
    })
    expect(five.layout).toBe('ring')
    for (const node of five.nodes) {
      for (const other of five.nodes) {
        if (other !== node) expect(overlap(node, other)).toBe(false)
      }
    }
    const branched = layoutCycle({
      type: 'cycle',
      title: '枝分かれ',
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
      ],
      edges: [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'c' },
        { from: 'b', to: 'a' },
        { from: 'a', to: 'c' },
      ],
    })
    expect(branched.layout).toBe('layered')
  })

  it('draws a two-node loop with one outside node as a lens', () => {
    const layout = layoutCycle({
      type: 'cycle',
      title: '睡眠不足は集中力を下げ、さらなる睡眠不足を招く',
      caption: '悪循環',
      nodes: [
        { id: 'sleep', label: '睡眠不足' },
        { id: 'focus', label: '集中力低下' },
        { id: 'anxiety', label: '焦り' },
      ],
      edges: [
        { from: 'sleep', to: 'focus', label: '注意力が落ちる', polarity: '+' },
        { from: 'focus', to: 'sleep', label: '作業が長引く', polarity: '+' },
        { from: 'anxiety', to: 'sleep', label: '寝つきが悪くなる', polarity: '+' },
        { from: 'anxiety', to: 'anxiety', label: '自己強化', polarity: '+' },
      ],
    })
    const byId = Object.fromEntries(layout.nodes.map((node) => [node.id, node]))
    expect(layout.layout).toBe('lens')
    expect(byId.sleep.cx).toBeLessThan(byId.focus.cx)
    expect(byId.sleep.cy).toBeCloseTo(byId.focus.cy, 0)
    expect(byId.anxiety.cy).toBeGreaterThan(byId.sleep.y + byId.sleep.height)
    expect(byId.anxiety.cx).toBeCloseTo(byId.sleep.cx, 0)
    expect(byId.sleep.tone).toBe(1)
    expect(byId.focus.tone).toBe(1)
    expect(byId.anxiety.tone).toBe(2)

    const upper = layout.edges.find((edge) => edge.from === 'sleep' && edge.to === 'focus')!
    const lower = layout.edges.find((edge) => edge.from === 'focus' && edge.to === 'sleep')!
    const link = layout.edges.find((edge) => edge.from === 'anxiety' && edge.to === 'sleep')!
    const loop = layout.edges.find((edge) => edge.from === 'anxiety' && edge.to === 'anxiety')!
    expect(upper.kind).toBe('lens')
    expect(upper.text).toBe('+ 注意力が落ちる')
    expect(upper.path).toContain('C ')
    expect(upper.labelY + upper.labelHeight).toBeLessThanOrEqual(byId.sleep.y)
    expect(lower.path).toContain('C ')
    expect(lower.labelY).toBeGreaterThanOrEqual(byId.sleep.y + byId.sleep.height)
    expect(link.path).not.toContain('C ')
    const linkPoints = link.path.match(/-?\d+(?:\.\d+)?/g)!.map(Number)
    expect(linkPoints[0]).toBeCloseTo(linkPoints[2], 0)
    expect(linkPoints[1]).toBeGreaterThan(linkPoints[3])
    expect(loop.path).toContain('C ')
    expect(loop.labelX).toBeGreaterThanOrEqual(byId.anxiety.x + byId.anxiety.width)
    expect(layout.center?.titleLines.join('')).toBe('悪循環')

    const labels = layout.edges.map((edge) => ({
      x: edge.labelX,
      y: edge.labelY,
      width: edge.labelWidth,
      height: edge.labelHeight,
    }))
    const center = layout.center!
    const centerBox = {
      x: center.x - center.titleLines.reduce((width, line) => Math.max(width, line.length * 12), 0) / 2,
      y: center.y - 12,
      width: center.titleLines.reduce((width, line) => Math.max(width, line.length * 12), 0),
      height: 24,
    }
    for (const label of labels) {
      expect(label.x).toBeGreaterThanOrEqual(-0.5)
      expect(label.y).toBeGreaterThanOrEqual(-0.5)
      expect(label.x + label.width).toBeLessThanOrEqual(layout.width + 0.5)
      expect(label.y + label.height).toBeLessThanOrEqual(layout.height + 0.5)
      for (const node of layout.nodes) expect(overlap(label, node)).toBe(false)
      expect(overlap(label, centerBox)).toBe(false)
    }
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) expect(overlap(labels[i], labels[j])).toBe(false)
    }
    for (const node of layout.nodes) expect(overlap(node, centerBox)).toBe(false)

    const html = renderToStaticMarkup(
      <VisualV2View
        spec={{
          type: 'cycle',
          title: '睡眠不足は集中力を下げ、さらなる睡眠不足を招く',
          caption: '悪循環',
          nodes: [
            { id: 'sleep', label: '睡眠不足' },
            { id: 'focus', label: '集中力低下' },
            { id: 'anxiety', label: '焦り' },
          ],
          edges: [
            { from: 'sleep', to: 'focus', label: '注意力が落ちる', polarity: '+' },
            { from: 'focus', to: 'sleep', label: '作業が長引く', polarity: '+' },
            { from: 'anxiety', to: 'sleep', label: '寝つきが悪くなる', polarity: '+' },
            { from: 'anxiety', to: 'anxiety', label: '自己強化', polarity: '+' },
          ],
        }}
        alt="睡眠不足の循環"
      />,
    )
    expect(html).toContain('md-visual-cycle--lens')
    expect(html).toContain('md-visual-edge--lens')
    expect(html).toContain('md-visual-node--tone-2')
  })

  it('keeps a long lens caption out of the arc and layered labels next to their edges', () => {
    const crowded = layoutCycle({
      type: 'cycle',
      title: '採用が遅れ、案件が滞る',
      caption: '人が足りないほど紹介依頼が増え、面接の列が長くなる',
      nodes: [
        { id: 'hire', label: '採用の遅れ' },
        { id: 'load', label: '既存メンバーの負荷' },
        { id: 'queue', label: '候補者の待ち行列' },
      ],
      edges: [
        { from: 'hire', to: 'load', label: '残業が増える', polarity: '+' },
        { from: 'load', to: 'hire', label: '選考に手が回らない', polarity: '+' },
        { from: 'queue', to: 'hire', label: '一人あたりの面接時間が減る', polarity: '+' },
        { from: 'queue', to: 'queue', label: '辞退が次の辞退を招く', polarity: '+' },
      ],
    })
    expect(crowded.layout).toBe('lens')
    expect(crowded.center).toBeUndefined()

    const looped = layoutCycle({
      type: 'cycle',
      title: '自信が欠けると確認が増える',
      nodes: [
        { id: 'doubt', label: '自信の不足' },
        { id: 'check', label: '確認の反復' },
      ],
      edges: [
        { from: 'doubt', to: 'check', label: '何度も見返す', polarity: '+' },
        { from: 'check', to: 'doubt', label: '終わりが見えない', polarity: '+' },
        { from: 'doubt', to: 'doubt', label: '自己強化', polarity: '+' },
      ],
    })
    const doubt = looped.nodes.find((node) => node.id === 'doubt')!
    const self = looped.edges.find((edge) => edge.kind === 'self')!
    expect(self.labelY + self.labelHeight).toBeLessThanOrEqual(doubt.y)
    expect(self.labelY).toBeGreaterThanOrEqual(-0.5)
    for (const edge of looped.edges) {
      expect(edge.labelY).toBeGreaterThanOrEqual(-0.5)
      expect(edge.labelY + edge.labelHeight).toBeLessThanOrEqual(looped.height + 0.5)
    }

    const branched = layoutCycle({
      type: 'cycle',
      title: '一本道ではない循環',
      nodes: [
        { id: 'a', label: '発見' },
        { id: 'b', label: '対応' },
        { id: 'c', label: '再発' },
        { id: 'd', label: '記録' },
      ],
      edges: [
        { from: 'a', to: 'b', label: '直す', polarity: '+' },
        { from: 'b', to: 'c', label: '残る', polarity: '+' },
        { from: 'c', to: 'a', label: 'また見つかる', polarity: '+' },
        { from: 'b', to: 'd', label: '残す', polarity: '+' },
        { from: 'd', to: 'b', label: '参照する', polarity: '+' },
      ],
    })
    const lowest = Math.max(...branched.nodes.map((node) => node.y + node.height))
    const labels = branched.edges.map((edge) => ({
      x: edge.labelX,
      y: edge.labelY,
      width: edge.labelWidth,
      height: edge.labelHeight,
    }))
    for (const edge of branched.edges) {
      const from = branched.nodes.find((node) => node.id === edge.from)!
      const to = branched.nodes.find((node) => node.id === edge.to)!
      const near = Math.min(
        Math.abs(edge.labelY + edge.labelHeight / 2 - from.cy),
        Math.abs(edge.labelY + edge.labelHeight / 2 - to.cy),
      )
      expect(near).toBeLessThan(90)
      expect(edge.labelY).toBeLessThan(lowest + 40)
    }
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) expect(overlap(labels[i], labels[j])).toBe(false)
    }
  })
})

describe('semantic v2 SSR', () => {
  for (const entry of VALID_V2_FIXTURES) {
    it(`renders ${entry.name} to static markup`, () => {
      const html = renderToStaticMarkup(<VisualV2View spec={entry.spec} alt={`${entry.name} summary`} />)
      expect(html).toContain(entry.spec.title)
      expect(html).toContain('md-visual')
      expect(html).toContain(`${entry.name} summary`)
    })
  }

  it('renders the same markup twice', () => {
    const spec = fixture('heatmap-numeric-null-missing')
    const one = renderToStaticMarkup(<VisualV2View spec={spec} alt="summary" />)
    const two = renderToStaticMarkup(<VisualV2View spec={spec} alt="summary" />)
    expect(one).toBe(two)
  })

  it('keeps missing heatmap cells distinct from zero', () => {
    const html = renderToStaticMarkup(
      <VisualV2View spec={fixture('heatmap-numeric-null-missing')} alt="heatmap" />,
    )
    expect(html).toContain('data-missing="true"')
    expect(html).toContain('>0<')
  })

  it('signals tied bottleneck minima', () => {
    render(<VisualV2View spec={fixture('bottleneck-tied-minimum')} alt="bottleneck" />)
    expect(screen.getByText(/2 工程が同率で最小/)).toBeInTheDocument()
    expect(screen.getAllByText('ボトルネック').length).toBe(2)
  })
})

describe('visual v2 through Markdoc', () => {
  const source = (json: unknown) => [
    'Before',
    '',
    '{% visual engine="article-visual" version="2" alt="Semantic summary" %}',
    '',
    '```json',
    JSON.stringify(json),
    '```',
    '',
    '{% /visual %}',
    '',
    'After',
  ].join('\n')

  it('parses and renders a v2 payload', () => {
    const spec = fixture('decomposition-quantitative-residual')
    expect(parseVisualSpec('article-visual', '2', 'Semantic summary', JSON.stringify(spec)).ok).toBe(true)
    render(<MarkdocView source={source(spec)} />)
    expect(screen.getByText(spec.title)).toBeInTheDocument()
    expect(screen.getByText('After')).toBeInTheDocument()
  })

  it('falls back to alt for an invalid v2 payload but keeps the article', () => {
    render(
      <MarkdocView
        source={source({
          type: 'cycle',
          title: 'Broken',
          nodes: [{ id: 'a', label: 'A' }],
          edges: [{ from: 'a', to: 'missing' }],
        })}
      />,
    )
    expect(screen.getByText('Semantic summary')).toBeInTheDocument()
    expect(screen.getByText('After')).toBeInTheDocument()
  })
})

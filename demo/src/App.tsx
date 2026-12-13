import { useState } from 'react'
import cytoscape from 'cytoscape'
import * as echarts from 'echarts'
import vegaEmbed from 'vega-embed'
import {
  MarkdocReader,
  MarkdocView,
  Tab,
  Tabs,
  type ProcessDocumentV1,
  createChartRenderer,
  createCytoscapeGraphHandler,
  createEChartsChartHandler,
  createGraphRenderer,
  createVegaLiteChartHandler,
  mockTreemapAi,
} from '@hskksk/markdoc-react'
import layoutRegressions from './sample-layout-regressions.md?raw'
import visualizations from './sample-visualizations.md?raw'
import dockerSample from './sample-docker.md?raw'
import orderProcess from '../../docs/design/business-process/examples/order-process.v1.json'

const chartRenderer = createChartRenderer({
  echarts: createEChartsChartHandler(echarts),
  'vega-lite': createVegaLiteChartHandler(vegaEmbed),
})

const graphRenderer = createGraphRenderer({
  cytoscape: createCytoscapeGraphHandler(cytoscape),
})

const externalVisuals = `

## 外部描画エンジン

\`chart\` はチャートライブラリの設定を、\`graph\` はノードと接続のデータを受け取ります。

### 時間別の受付件数（ECharts）

{% chart engine="echarts" height="280" %}
\`\`\`json
{
  "tooltip": { "trigger": "axis" },
  "xAxis": { "type": "category", "data": ["9時", "10時", "11時", "12時"] },
  "yAxis": { "type": "value", "name": "件数" },
  "series": [{ "type": "line", "name": "受付件数", "data": [12, 20, 9, 16] }]
}
\`\`\`
{% /chart %}

### サービス依存ネットワーク（Cytoscape）

{% graph engine="cytoscape" height="260" %}
\`\`\`json
{
  "elements": [
    { "data": { "id": "a", "label": "API" } },
    { "data": { "id": "b", "label": "DB" } },
    { "data": { "source": "a", "target": "b" } }
  ],
  "layout": { "name": "grid", "animate": false }
}
\`\`\`
{% /graph %}
`

const orderDocument = orderProcess as ProcessDocumentV1
const processExample: ProcessDocumentV1 = {
  ...orderDocument,
  view: { initial: 'process', orientation: 'top-down', showConfidence: true },
  comparison: {
    mode: 'revision',
    baseline: {
      ...orderDocument.model,
      identity: { ...orderDocument.model.identity, revision: '0' },
      nodes: orderDocument.model.nodes.map(node => node.id === 'verify' ? { ...node, label: '注文内容を確認する' } : node),
    },
  },
  traces: [{
    id: 'example-order-case', model: orderDocument.model.identity, caseLabel: '例示の受注記録',
    completeness: 'partial',
    events: [
      { id: 'order-arrived', nodeId: 'start', label: '注文到着', at: '2026-04-01T09:00:00Z', evidenceIds: [] },
      { id: 'order-submitted', nodeId: 'submit', label: '受付', at: '2026-04-01T09:01:00Z', after: ['order-arrived'], evidenceIds: [] },
      { id: 'unknown-signal', label: '対応先が不明の通知', evidenceIds: [] },
    ],
    traversedEdgeIds: ['e1'],
  }],
  metrics: [{
    id: 'illustrative-work', model: orderDocument.model.identity,
    observations: [
      { id: 'verify-work', target: { kind: 'node', id: 'verify' }, label: '内容の検証', value: 480 },
      { id: 'review-work', target: { kind: 'node', id: 'review' }, label: '人による審査', value: 720 },
    ].map(({ id, label, target, value }) => ({
      id, label, target: { kind: 'node', id: target.id }, value, measure: 'workDuration',
      unit: 's', basis: 'illustrative', statistic: 'point', scope: '説明用の仮定', evidenceIds: [],
    })),
  }],
}

const processSource = [
  '# 受注業務の流れと記録', '',
  '同じ受注モデルを切り替えて読めます。Process は工程と担当、Data はデータ操作、Evidence は根拠、Analysis は工程別の指標を表示します。Changes は前の版との比較、Trace はケース例に記録された経路です。', '',
  '{% process version="1" alt="受注の確認から登録まで。データ操作と根拠を切り替えて確認できます。" %}',
  '```json',
  JSON.stringify(processExample, null, 2),
  '```',
  '{% /process %}',
].join('\n')

const catalogSource = visualizations + externalVisuals
const treemap = { ai: mockTreemapAi, theme: 'dark', mode: 'minimap' } as const

function LayoutDemo() {
  const [width, setWidth] = useState('full')

  return (
    <>
      <label className="demo-width-control">
        表示幅
        <select value={width} onChange={event => setWidth(event.target.value)}>
          <option value="full">本文幅</option>
          <option value="narrow">狭い幅（最大320px）</option>
        </select>
      </label>
      <div className="demo-layout-preview" data-width={width}>
        <MarkdocView source={layoutRegressions} theme="dark" />
      </div>
    </>
  )
}

export function App() {
  return (
    <main className="demo-page">
      <h1>Markdoc React デモ</h1>
      <Tabs>
        <Tab label="業務プロセス">
          <MarkdocView source={processSource} theme="dark" />
        </Tab>
        <Tab label="可視化カタログ">
          <MarkdocReader
            key="catalog"
            source={catalogSource}
            chartRenderer={chartRenderer}
            graphRenderer={graphRenderer}
            theme="dark"
            treemap={treemap}
          />
        </Tab>
        <Tab label="レイアウト検証">
          <LayoutDemo />
        </Tab>
        <Tab label="記事とミニマップ">
          <MarkdocReader key="article" source={dockerSample} theme="dark" treemap={treemap} />
        </Tab>
      </Tabs>
    </main>
  )
}

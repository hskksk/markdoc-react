import cytoscape from 'cytoscape'
import * as echarts from 'echarts'
import vegaEmbed from 'vega-embed'
import {
  MarkdocReader,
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

const vizAppendix = `

## 参考: チャート埋め込み

Markdoc の chart / graph タグも同じ Reader で並べられます。

### ECharts

{% chart engine="echarts" height="280" %}
\`\`\`json
{
  "xAxis": { "type": "category", "data": ["A", "B", "C"] },
  "yAxis": { "type": "value" },
  "series": [{ "type": "bar", "data": [12, 20, 9] }]
}
\`\`\`
{% /chart %}

### サービス依存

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

## 参考: セクション可視化（Article Visual v1）

本文中の関係を、色や座標ではなく意味構造から描きます。

### 流れ

{% visual engine="article-visual" version="1" alt="入力が検証を経て出力へ流れる" %}
\`\`\`json
{
  "type": "flow",
  "title": "検証を通過した入力だけを出力する",
  "nodes": [
    { "id": "input", "label": "入力", "icon": "document" },
    { "id": "check", "label": "検証", "emphasis": true, "icon": "shield" },
    { "id": "output", "label": "出力", "icon": "service" }
  ],
  "edges": [
    { "from": "input", "to": "check" },
    { "from": "check", "to": "output" }
  ]
}
\`\`\`
{% /visual %}

### 比較

{% visual engine="article-visual" version="1" alt="常設権限と短命な能力を比較する" %}
\`\`\`json
{
  "type": "comparison",
  "title": "常設権限を短命な能力へ置き換える",
  "sides": [{ "label": "常設権限" }, { "label": "短命な能力", "emphasis": true }],
  "rows": [
    { "axis": "有効期間", "cells": [{ "label": "失効まで残る" }, { "label": "必要な時間だけ" }] },
    { "axis": "漏えい時", "cells": [{ "label": "長期間悪用" }, { "label": "時間経過で失効" }] }
  ]
}
\`\`\`
{% /visual %}

### 数量

{% visual engine="article-visual" version="1" alt="権限の有効期間を短縮する" %}
\`\`\`json
{
  "type": "chart",
  "title": "権限の有効期間を短縮する",
  "variant": "bar",
  "unit": "分",
  "values": [
    { "label": "常設キー", "value": 1440 },
    { "label": "短命な能力", "value": 15, "emphasis": true }
  ]
}
\`\`\`
{% /visual %}

## 参考: 意味構造の可視化 (v2)

\`visual\` タグは意味の構造を描きます。数値の一般グラフは既存の \`chart\`、ノードネットワークは \`graph\`、自由な図は \`diagram\` を使います。

### 睡眠と集中力の悪循環

{% visual engine="article-visual" version="2" alt="睡眠不足が集中力を下げ、さらに睡眠不足を招く悪循環。焦りは睡眠不足を強める自己ループを持ち、集中力低下から睡眠不足へ戻る双方向の関係。" %}
\`\`\`json
{
  "type": "cycle",
  "title": "睡眠不足は集中力を下げ、さらなる睡眠不足を招く",
  "nodes": [
    { "id": "sleep", "label": "睡眠不足" },
    { "id": "focus", "label": "集中力低下" },
    { "id": "anxiety", "label": "焦り" }
  ],
  "edges": [
    { "from": "sleep", "to": "focus", "label": "注意力が落ちる", "polarity": "+" },
    { "from": "focus", "to": "sleep", "label": "作業が長引く", "polarity": "+" },
    { "from": "anxiety", "to": "sleep", "label": "寝つきが悪くなる", "polarity": "+" },
    { "from": "anxiety", "to": "anxiety", "label": "自己強化", "polarity": "+" }
  ]
}
\`\`\`
{% /visual %}

### 平日と休日の起床時刻

{% visual engine="article-visual" version="2" alt="平日と休日の起床時刻の分布。平日は7時前後に集中し、休日は遅く広がる。説明用の例示データで、単位は時。" %}
\`\`\`json
{
  "type": "distribution",
  "title": "平日と休日の起床時刻",
  "axisLabel": "起床時刻",
  "unit": "時",
  "basis": "illustrative",
  "caption": "説明用の例示データで、観測値ではない。",
  "series": [
    {
      "label": "平日",
      "points": [
        { "value": 5.5, "density": 0.1 },
        { "value": 6.5, "density": 0.8 },
        { "value": 7.5, "density": 0.4 },
        { "value": 8.5, "density": 0.1 }
      ]
    },
    {
      "label": "休日",
      "points": [
        { "value": 5.5, "density": 0.05 },
        { "value": 6.5, "density": 0.3 },
        { "value": 7.5, "density": 0.7 },
        { "value": 8.5, "density": 0.5 }
      ]
    }
  ]
}
\`\`\`
{% /visual %}

### 申請処理のボトルネック

{% visual engine="article-visual" version="2" alt="申請処理の工程別処理能力。受付と一次審査がともに毎時60件で同率の最小、最終承認は毎時100件。単位は件/時。" %}
\`\`\`json
{
  "type": "bottleneck",
  "title": "申請処理の工程別処理能力",
  "unit": "件/時",
  "stages": [
    { "id": "receive", "label": "受付", "capacity": 120, "required": 2 },
    { "id": "review", "label": "一次審査", "capacity": 90, "required": 1.5 },
    { "id": "approve", "label": "最終承認", "capacity": 100, "required": 1 }
  ]
}
\`\`\`
{% /visual %}

### データ公開の層

{% visual engine="article-visual" version="2" alt="データ公開の3層。取り込み層、変換層、公開層の順に積み上がる。色ではなく記載順が関係を表す。" %}
\`\`\`json
{
  "type": "layers",
  "title": "データ公開の層",
  "layers": [
    {
      "label": "取り込み層",
      "detail": "外部データを検証して受け取る",
      "items": [{ "label": "受信" }, { "label": "スキーマ検証" }]
    },
    {
      "label": "変換層",
      "detail": "正規化と集計を行う",
      "items": [{ "label": "クレンジング" }, { "label": "集計" }]
    },
    {
      "label": "公開層",
      "detail": "利用者向けに配信する",
      "items": [{ "label": "API" }, { "label": "ダッシュボード" }]
    }
  ]
}
\`\`\`
{% /visual %}

### 時間帯別の混雑度

{% visual engine="article-visual" version="2" alt="地域と時間帯別の混雑度。数値は0から100。東京の昼は欠損で、ゼロではない。" %}
\`\`\`json
{
  "type": "heatmap",
  "title": "時間帯別の混雑度",
  "caption": "値は混雑度で、0から100の数値。欠損はゼロではない。",
  "rows": [
    { "id": "hokkaido", "label": "北海道" },
    { "id": "tokyo", "label": "東京" },
    { "id": "osaka", "label": "大阪" }
  ],
  "columns": [
    { "id": "morning", "label": "朝" },
    { "id": "noon", "label": "昼" },
    { "id": "night", "label": "夜" }
  ],
  "cells": [
    { "row": "hokkaido", "column": "morning", "value": 20 },
    { "row": "hokkaido", "column": "noon", "value": 35 },
    { "row": "hokkaido", "column": "night", "value": 15 },
    { "row": "tokyo", "column": "morning", "value": 85 },
    { "row": "tokyo", "column": "noon", "value": null },
    { "row": "tokyo", "column": "night", "value": 70 },
    { "row": "osaka", "column": "morning", "value": 60 },
    { "row": "osaka", "column": "noon", "value": 55 },
    { "row": "osaka", "column": "night", "value": 45 }
  ],
  "scale": { "kind": "numeric", "min": 0, "max": 100 }
}
\`\`\`
{% /visual %}

### 年間運用費の内訳

{% visual engine="article-visual" version="2" alt="年間運用費1000万円の内訳。人件費520万円、外注費210万円、設備費150万円、残差120万円の合計。" %}
\`\`\`json
{
  "type": "decomposition",
  "title": "年間運用費の内訳",
  "mode": "quantitative",
  "unit": "万円",
  "total": { "label": "年間運用費", "value": 1000 },
  "parts": [
    { "label": "人件費", "value": 520 },
    { "label": "外注費", "value": 210 },
    { "label": "設備費", "value": 150 },
    { "label": "残差（その他）", "value": 120 }
  ]
}
\`\`\`
{% /visual %}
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

const processAppendix = [
  '## 業務プロセス', '',
  '{% process version="1" alt="受注の確認から登録まで。データ操作と根拠を切り替えて確認できます。" %}',
  '```json',
  JSON.stringify(processExample, null, 2),
  '```',
  '{% /process %}',
].join('\n')

const source = dockerSample + vizAppendix + '\n\n' + visualizations.replace(/^# /, '## ') + '\n\n' + layoutRegressions.replace(/^# /, '## ') + '\n\n' + processAppendix

export function App() {
  return (
    <div className="demo-page">
      <h1>@hskksk/markdoc-react — treemap minimap demo</h1>
      <p className="demo-lede">
        右側は mem の HTML デモと同じタイル型ミニマップ（章番号・SVG リンク・モック AI）。左をスクロールすると対応タイルがハイライトされます。
      </p>
      <MarkdocReader
        source={source}
        chartRenderer={chartRenderer}
        graphRenderer={graphRenderer}
        theme="dark"
        treemap={{ ai: mockTreemapAi, theme: 'dark', mode: 'minimap' }}
      />
    </div>
  )
}

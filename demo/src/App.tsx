import cytoscape from 'cytoscape'
import * as echarts from 'echarts'
import vegaEmbed from 'vega-embed'
import {
  MarkdocReader,
  createChartRenderer,
  createCytoscapeGraphHandler,
  createEChartsChartHandler,
  createGraphRenderer,
  createVegaLiteChartHandler,
  mockTreemapAi,
} from '@hskksk/markdoc-react'
import dockerSample from './sample-docker.md?raw'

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
`

const source = dockerSample + vizAppendix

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

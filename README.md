# @hskksk/markdoc-react

Portable React renderer for [Markdoc](https://markdoc.dev) documents. It ships the
`parse → transform → render` pipeline with a built-in tag set, and keeps heavy
dependencies (highlighting, diagrams, math) out of the core through dependency
injection.

- Framework agnostic: works in Vite/React SPA and Next.js (client component or
  server transform + client render).
- Zero runtime dependencies besides `@markdoc/markdoc`.
- Markdoc never executes JavaScript, so rendering untrusted or AI-generated
  content is safe by construction.
- Semantic CSS classes plus CSS variables, shipped as a single stylesheet.

## Install

```bash
pnpm add @hskksk/markdoc-react
```

Import the base styles once, in your app entry:

```ts
import '@hskksk/markdoc-react/styles.css'
```

## Preview on GitHub

GitHub previews Markdown on blob pages and shows Markdoc files as source.
[`userscript/github-markdoc.user.js`](userscript/github-markdoc.user.js) renders
`.mdoc` and `.markdoc` blob pages with `MarkdocView`. It does nothing on
`raw.githubusercontent.com` or on a `/raw/` URL.

1. Install [Tampermonkey](https://www.tampermonkey.net/) or
   [Greasemonkey](https://www.greasespot.net/).
2. Open the raw script and accept the install prompt:
   `https://github.com/hskksk/markdoc-react/raw/main/userscript/github-markdoc.user.js`

`pnpm build:userscript` rebuilds that file from `MarkdocView`.

## Usage

```tsx
import { MarkdocView } from '@hskksk/markdoc-react'

export function DocumentView({ source }: { source: string }) {
  return <MarkdocView source={source} />
}
```

### Built-in tags

| Tag | Syntax | Notes |
| --- | --- | --- |
| `callout` | `{% callout type="warning" %}…{% /callout %}` | `note` \| `tip` \| `warning` \| `error` |
| `tabs` / `tab` | `{% tabs %}{% tab label="A" %}…{% /tab %}{% /tabs %}` | interactive |
| `details` | `{% details summary="More" %}…{% /details %}` | `<details>` element |
| `badge` | `{% badge type="success" %}new{% /badge %}` | inline |
| `kbd` | `Press {% kbd %}⌘K{% /kbd %}` | inline |
| `math` | `{% math %}E = mc^2{% /math %}` | display math (`display` defaults to `true`). `display=false` for inline |
| `diagram` | `{% diagram %}` + fenced block, `{% diagram source="..." /%}`, or a plain body | `type="d2"` or a `d2` fence. A fence keeps indentation; a plain body does not |
| `chart` | `{% chart engine="echarts" %}` + JSON fence or body | `engine` is `echarts` or `vega-lite`. Optional `height` (e.g. `360` or `40vh`) |
| `visual` | `{% visual engine="article-visual" version="1" alt="..." %}` + JSON fence | semantic diagrams; v2 adds six types |
| `graphics` | `{% graphics version="1" alt="..." %}` + JSON fence | composable SVG primitives and automatic layout |
| `model` | `{% model version="1" alt="..." %}` + JSON fence | bounded arithmetic, controls, outputs |
| `graph` | `{% graph engine="cytoscape" %}` + JSON fence or body | `engine` is `cytoscape`. Optional `height` |
| `visual` | `{% visual engine="article-visual" version="2" alt="…" %}` + JSON fence | Semantic v2 types; see below. `version="1"` keeps the existing payloads |
| `graphics` | `{% graphics version="1" alt="…" %}` + JSON fence | Declarative SVG scene tree. No raw SVG/HTML/JS. See below |

`{% math %}` renders a `<span>`, including when `display` is true, so it can sit
inside a paragraph. `$...$` is not parsed.

Block tags (`callout`, `tabs`, `details`, `diagram`, `chart`, `graph`, `visual`)
need to be their own block, with the body on the following lines. A single-line
tag is inline Markdown, and the browser will not keep a block element inside a
paragraph.

### Semantic visualizations (v2)

Use the `visual` tag when the point is a **semantic structure** — a cycle,
distribution, bottleneck, stack, matrix, or breakdown — rather than a numeric
chart. Reach for `chart` for general numbers, `graph` for engine-rendered
node/edge networks, and `diagram` for freeform drawings or literal source. v2 is
additive: `version="2"` adds the six types below and still accepts the existing
v1 payloads. Every figure states provenance, units, and only the relationships
the surrounding text supports.

All six types share `type`, `title`, and optional `caption`.

| Type | Fields | Notes |
| --- | --- | --- |
| `cycle` | `nodes [{id,label,detail?}]`, `edges [{from,to,label?,polarity?}]` | Directed cycles, branches, self-loops, and bidirectional pairs. `polarity` is `+`, `-`, or `unknown`. |
| `distribution` | `axisLabel`, `unit?`, `basis`, `series [{label, points [{value,density}]}]` | Shared x/y scale. `basis` is `illustrative`, `observed`, or `modeled`. Values strictly increase; `density` is non-negative. |
| `bottleneck` | `unit`, `stages [{id,label,capacity,required}]` | Shows the smallest `capacity / required` ratio. `required` is positive; describe tied minima as ties. |
| `layers` | `layers [{label,detail?,items [{label,detail?}]}]` | Listed order is the stack order. Do not imply rank through color. |
| `heatmap` | `rows [{id,label}]`, `columns [{id,label}]`, `cells [{row,column,value}]`, `scale` | `scale` is `{kind:"numeric",min,max}` or `{kind:"ordinal",values:[…]}`. A missing cell is `null`, not zero. |
| `decomposition` | `mode`, `unit?`, `total {label,value?}`, `parts [{label,value?,children?}]` | `mode` is `structure` or `quantitative`. Quantitative values are non-negative and parts plus an explicit residual must sum to the total. |

Cycle example with an edge label, polarity, a self-loop, and a bidirectional pair:

````mdoc
{% visual engine="article-visual" version="2" alt="睡眠不足が集中力を下げ、さらに睡眠不足を招く悪循環。焦りは睡眠不足を強める自己ループを持つ。" %}
```json
{
  "type": "cycle",
  "title": "睡眠不足は集中力を下げ、さらなる睡眠不足を招く",
  "caption": "悪循環",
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
```
{% /visual %}
````

A simple loop, with one edge into and out of each node, is drawn as a ring.
Four nodes sit on the corners, the first node at the top left, and the title
and caption sit in the middle. A two-node loop with one outside node is drawn
as a lens: the pair sits left and right, the first edge of the pair runs along
the upper arc, and the outside node sits under the node it touches. A self-loop
on that outside node stays beside it. A caption that fits on one short line
sits between the arcs. A longer caption stays with the figure heading. Any
other branch, including a self-loop on one of the pair, keeps
the layered layout. Label self-loops and reciprocal pairs so they are not
mistaken for duplicate edges.

Distribution example with two series, a common axis, and illustrative data:

````mdoc
{% visual engine="article-visual" version="2" alt="平日と休日の起床時刻の分布。平日は7時前後に集中し、休日は遅く広がる。例示データ、単位は時。" %}
```json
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
```
{% /visual %}
````

Both series share one axis and density scale. `basis: "illustrative"` and the
caption say the data is illustrative; use `observed` or `modeled` only when that
is true, and state the source in the text or caption.

Validation and limits:

- One block is at most 64 KiB of JSON, with nesting up to 8 levels.
- v2 caps are 40 nodes / 80 edges for `cycle`. Type-specific limits are smaller:
  distribution 1–6 series with 2–300 points each, bottleneck 1–20 stages, layers
  1–12, heatmap 1–40 rows / 1–20 columns / 800 cells, decomposition 1–12 parts
  with depth 4.
- `alt` is required and must be 1–240 characters.
- Unknown fields, unknown values, non-finite numbers, and forbidden keys are
  rejected; the schema is a strict allowlist.
- An unknown engine/version or an invalid spec renders the `alt` text with a
  short fallback note instead of guessing.
- For SSR, parse on the server with `parseVisualSpec` from
  `@hskksk/markdoc-react/server` (the same server-safe entry as
  `createMarkdocConfig`). It has no `"use client"` boundary.

Accessibility and authoring checklist:

- `alt` summarizes the figure's message; it is not a dump of the JSON or a repeat
  of the title.
- Show the unit, axis label, legend, scale, and provenance (`basis`, `caption`).
- Long Japanese labels must wrap; keep node/layer labels short and move detail
  into `detail` or `caption`.
- Do not encode meaning only with color. Use labels, polarity, order, and shape
  as well.
- A missing heatmap cell is `null`; never write `0` for missing data.
- Do not imply facts the text does not support.

### Fences and tags

Tags inside a fence run only when both of these allow it:

- The site passes `fenceTags="document"` (the default). `fenceTags="off"` renders
  every fence as source. A document cannot turn that back on. This is a prop of
  `MarkdocView` / `createMarkdocConfig`, not something the document can set.
- The fence itself is not a literal example. Languages `md`, `markdown`,
  `markdoc`, and `mdoc` are literal unless the fence says `{% process=true %}`.
  Any fence can opt out with `{% process=false %}`.

```ts {% process=false %}
{% callout %}shown as text{% /callout %}
```

```md {% process=true %}
{% callout %}this callout renders{% /callout %}
```

```tsx
<MarkdocView source={source} fenceTags="off" />
```

Replacing `nodes.fence` in `config` opts out of this policy, because that
replaces the built-in fence. `theme` is the Mermaid theme (`light` or `dark`).
It does not change the stylesheet or the syntax highlighter. Set Shiki's theme
on `createShikiRenderer`.

Highlighted HTML, diagram SVG, and chart/graph canvases are inserted from the adapters you pass in.
`createMermaidRenderer` initializes Mermaid with `securityLevel: 'strict'`.
Treat that HTML as trusted to the same degree as the highlighter or diagram
library. Markdoc itself escapes raw HTML in the document.

### Article visuals

`{% visual %}` draws a semantic figure from structured JSON: cards, sequence,
interaction, comparison, pros/cons, hierarchy, flow, matrix, and chart. The
renderer owns layout, color, and accessibility, so the payload cannot set CSS,
coordinates, URLs, or raw SVG. `alt` is required (1–240 characters) and is used
as the figure description and the fallback text.

~~~mdoc
{% visual engine="article-visual" version="1" alt="検証を通過した入力だけを出力する" %}
```json
{
  "type": "flow",
  "title": "検証を通過した入力だけを出力する",
  "nodes": [
    { "id": "input", "label": "入力" },
    { "id": "check", "label": "検証", "emphasis": true },
    { "id": "output", "label": "出力" }
  ],
  "edges": [
    { "from": "input", "to": "check" },
    { "from": "check", "to": "output" }
  ]
}
```
{% /visual %}
~~~

The body must be a single `json` fence. If a JSON string may contain Markdoc
tag syntax (`{% … %}`), add `{% process=false %}` to the fence info so Markdoc
does not tokenize it:

~~~mdoc
```json {% process=false %}
{"type":"cards","title":"Tags stay literal","items":[{"label":"Use {% badge %}x{% /badge %}"},{"label":"Plain"}]}
```
~~~

Validation is shared with the server entry. `parseVisualSpec(engine, version,
alt, source)` returns `{ ok: true, spec }` or `{ ok: false, issues }` and is
exported from `@hskksk/markdoc-react/server`. `parseArticleVisualSpecV1` and
`validateArticleVisualSpecV1` are also available from the legacy
`@hskksk/markdoc-react/section-visual` subpath. Limits include a 64 KiB UTF-8
budget, nesting depth 8, forbidden `__proto__` / `constructor` keys, finite
numbers, per-type item counts, and at most two emphasis items.

An invalid payload, unknown engine, or unsupported version renders a local
fallback with the `alt` text and keeps the rest of the document visible; it is
never guessed or partially drawn. `Markdoc.validate` reports the same issues,
so a strict CI check can fail on invalid content without breaking normal
reading.

`styles.css` includes the visual styles. `MarkdocView`'s `theme="dark"` prop
switches the figure palette, and hosts can override the `--markdoc-*` tokens
(for example `--markdoc-accent`, `--markdoc-fg`, `--markdoc-panel`,
`--markdoc-av-blue`).

### Injecting highlighting, diagrams, and math

The core does not import `mermaid`, `katex`, or a syntax highlighter. Pass an
adapter built from the library you already use:

```tsx
import { MarkdocView, createMermaidRenderer, createHighlightJsRenderer } from '@hskksk/markdoc-react'
import mermaid from 'mermaid'
import hljs from 'highlight.js'

const diagramRenderer = createMermaidRenderer(mermaid)
const chartRenderer = createChartRenderer({
  echarts: createEChartsChartHandler(echarts),
  'vega-lite': createVegaLiteChartHandler(vegaEmbed),
})
const graphRenderer = createGraphRenderer({
  cytoscape: createCytoscapeGraphHandler(cytoscape),
})
const highlighter = createHighlightJsRenderer(hljs)

<MarkdocView
  source={source}
  highlighter={highlighter}
  diagramRenderer={diagramRenderer}
  chartRenderer={chartRenderer}
  graphRenderer={graphRenderer}
  theme="dark"
/>
```

Available adapters:

| Factory | Input |
| --- | --- |
| `createMermaidRenderer(mermaid)` | `mermaid` default export |
| `createD2Renderer(new D2())` | `@terrastruct/d2` instance |
| `createChartRenderer({ echarts, 'vega-lite' })` | `echarts`, `vega-embed` (+ `vega`, `vega-lite` peers) |
| `createGraphRenderer({ cytoscape })` | `cytoscape` default export |
| `createHighlightJsRenderer(hljs)` | `highlight.js` default export |
| `createShikiRenderer(highlighter, { theme })` | `shiki` highlighter |
| `createKatexRenderer(katex)` | `katex` default export |

Without an adapter the components degrade gracefully: fences render as escaped
code, diagrams show their source with a message, charts and graphs show JSON
source with a message, and math shows its TeX source.

Chart and graph tags accept **JSON only** (no executable JavaScript). Each
`engine` handler receives the parsed object: an ECharts `option`, a Vega-Lite
spec, or a Cytoscape options object (with `elements`, plus optional `style` /
`layout`).

Vega-Lite specs omitting `width` / `height` default to **`width: "container"`**
and the tag's `height` (or `"container"`), with `autosize` enabled so the chart
fills the canvas and responds to layout changes.

### Declarative graphics

`graphics` composes figures from a closed set of primitives (`rect`, `circle`,
`line`, `arrow`, `path`, `text`, `axis`, `group`, `row`, `column`, `grid`,
`stack`). It never accepts raw SVG, HTML, CSS, URLs, or JavaScript. The payload
is a JSON fence with a required `alt` attribute:

```markdoc
{% graphics version="1" alt="入力が検証を経て出力される流れ" %}
```json
{
  "viewBox": [0, 0, 320, 100],
  "elements": [
    { "type": "rect", "id": "a", "x": 10, "y": 20, "width": 120, "height": 60, "tone": "primary" },
    { "type": "text", "x": 70, "y": 50, "align": "center", "text": "入力" },
    { "type": "rect", "id": "b", "x": 190, "y": 20, "width": 120, "height": 60 },
    { "type": "arrow", "from": "a", "to": "b" }
  ]
}
```
{% /graphics %}
```

Arrows reference element or group `id`s in the same scene and connect to the
nearest rectangle or circle edge. Text wraps with `maxWidth` (including CJK) and
tone colors resolve through `--md-graphics-*` CSS variables. Invalid or
unsupported input renders the `alt` text and keeps the surrounding document.
Budgets: 200 nodes, depth 8, 500 path commands, 240 characters per text item,
and 64 KiB per block.

### App-specific tags

Extend the schema and the component map through the props:

```tsx
<MarkdocView
  source={source}
  config={{
    tags: {
      episode: {
        render: 'EpisodePlayer',
        selfClosing: true,
        attributes: { id: { type: String, required: true } },
      },
    },
  }}
  components={{ EpisodePlayer: ({ id }) => <audio data-id={id} /> }}
/>
```

`config` accepts `nodes`, `tags`, `variables`, and `functions` and is merged on
top of the built-ins. Partials are not resolved, and frontmatter is omitted
from the rendered tree.

`onError` receives a thrown transform error, or Markdoc's validation errors
when the document is invalid. Validation errors do not stop rendering. The
callback runs after render, not during it.

### Next.js

`MarkdocView` is a client component. In App Router, mark the file that uses it
with `"use client"`. You can also transform on the server and render on the
client, since Markdoc's renderable tree is serializable.

Import the server-safe entry from `@hskksk/markdoc-react/server` for the
server-side transform. It exports `createMarkdocConfig`, the built-in `nodes` /
`tags`, and the `slugify` helper **without** a `"use client"` boundary, so it
does not pull the React components or adapters into the server or RSC graph:

```tsx
// server
import Markdoc from '@markdoc/markdoc'
import { createMarkdocConfig } from '@hskksk/markdoc-react/server'

const content = Markdoc.transform(
  Markdoc.parse(source),
  createMarkdocConfig(undefined, { fenceTags: 'document' }),
)
// pass `content` to a client component and call Markdoc.renderers.react there
```

## Business process visualization

Use the `process` tag to show a versioned business process as a swimlane diagram, data operations, and evidence references. Use `ProcessView` in React and import validation, layout, and static HTML or SVG from `@hskksk/markdoc-react/process/server`. What to write is the [`markdoc-visualization`](https://github.com/hskksk/agent-skills/tree/main/skills/markdoc-visualization) skill. A synthetic order process is in [docs/design/business-process/examples/order-process.v1.json](docs/design/business-process/examples/order-process.v1.json).

## Declarative visualization authoring

What to write is the [`markdoc-visualization`](https://github.com/hskksk/agent-skills/tree/main/skills/markdoc-visualization) skill. This package's parsers decide whether a document is accepted. See [docs/visualization-authoring.md](docs/visualization-authoring.md) and the [public demo catalog](demo/src/sample-visualizations.md). Validate documents before publishing with `validateDocumentVisualizations(source)` from `/server`. Invalid payloads degrade to alt text at render time. The engines do not evaluate arbitrary JavaScript or fetch external resources.

## Streaming LLM output

`MarkdocView` parses whole documents. For token-by-token streaming (tags mixed
into model output), Markdoc's own parser is not the right tool; use a streaming
parser such as [`@mdocui/core`](https://www.npmjs.com/package/@mdocui/core) for
that and keep this package for stored documents.

## Related

This package generalizes the Markdoc setup used by
[`hskksk/podcaster`](https://github.com/hskksk/podcaster) and
[`hskksk/opencode-manager`](https://github.com/hskksk/opencode-manager).

## Demo site

The interactive demo in [`demo/`](demo/) is published from the `gh-pages`
branch (GitHub **project** Pages):

| Trigger | Workflow | URL |
| --- | --- | --- |
| Push to `main` | `demo-deploy.yml` | `https://<owner>.github.io/<repo>/` |
| Pull request | `demo-preview.yml` | `https://<owner>.github.io/<repo>/dev/preview-<number>/` |

For example
[https://hskksk.github.io/markdoc-react/](https://hskksk.github.io/markdoc-react/)
and
[https://hskksk.github.io/markdoc-react/dev/preview-22/](https://hskksk.github.io/markdoc-react/dev/preview-22/).
PR previews are linked in a comment on the pull request. See
[this write-up](https://zenn.dev/cherr/articles/03bfb448f45920) for the
overall `gh-pages` + subdirectory pattern.

### One-time repository setup (Deploy from a branch)

1. Open **Settings → Pages → Build and deployment**.
2. **Source:** **Deploy from a branch** (do not use GitHub Actions for Pages).
3. **Branch:** `gh-pages`, folder **`/ (root)`**, then save.

`demo-deploy.yml` and `demo-preview.yml` **push static files to the `gh-pages`
branch**. GitHub Pages publishes that branch; there is no separate
`deploy-pages` workflow.

The `gh-pages` branch is created on the first deploy (from `main` or a PR).
After changing the Pages source, wait a minute or re-run **Demo deploy** or
**Demo preview** so GitHub picks up the branch.

### Local demo

```bash
pnpm install
pnpm build
cd demo && pnpm install --ignore-workspace && pnpm dev
```

## Development

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

## Releases

Pushes to `main` run [semantic-release](https://semantic-release.gitbook.io/),
then **`npm stage publish --tag latest`** (via `@semantic-release/exec`).
The version is **not installable from the registry until a maintainer approves**
it on [npmjs.com](https://www.npmjs.com/) or with `npm stage approve` (2FA).
GitHub Releases and `v*` git tags are still created when CI succeeds.

After approval, install the **`latest`** dist-tag (default):

`pnpm add @hskksk/markdoc-react`

You can still pin an exact version, for example `pnpm add @hskksk/markdoc-react@0.4.2`.

Commit messages must follow [Conventional Commits](https://www.conventionalcommits.org/)
(for example `feat: …`, `fix: …`). Releases are skipped when there is nothing
to publish.

### Starting at `0.0.1`

semantic-release treats the last git tag as the previous version. With **no tags**,
the baseline is `0.0.0`:

| Commits since baseline | First version |
| --- | --- |
| `fix:` / `perf:` / … (patch) | `0.0.1` |
| `feat:` (minor) | `0.1.0` |
| `BREAKING CHANGE` | `1.0.0` |

To align the first release with **`0.0.1`** when history already contains
`feat:` commits, create a **`v0.0.0`** tag on the commit *before* those features
(or on the current `main` tip and merge a `fix:` commit next). Example:

```bash
git tag v0.0.0 <commit-sha>
git push origin v0.0.0
```

The next releasable `fix:` (or patch-level) commit on `main` will then stage
`0.0.1` on **`latest`**. You do not need to tag `v0.0.1` by hand.

### npm authentication (CI)

CI uses [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (OIDC) and
**`npm stage publish`** from `.github/workflows/release-staging.yml` (Node **24+** for
npm ≥ 11.5.1). Stage publish is allowed by default on Trusted Publishers; you do **not**
need to enable direct **`npm publish`** for this workflow.

On [npm → Package → Settings → Trusted Publisher](https://www.npmjs.com/package/@hskksk/markdoc-react/access),
add a publisher that matches this repository and workflow filename exactly (`hskksk/markdoc-react`,
`release-staging.yml`). Provenance is generated automatically for trusted publishing.

Do not set `registry-url` on `actions/setup-node` in this workflow (it can force token
auth and break OIDC). `@semantic-release/npm` only bumps `package.json`; publishing is
handled by `@semantic-release/exec` → `npm stage publish`.

## License

MIT

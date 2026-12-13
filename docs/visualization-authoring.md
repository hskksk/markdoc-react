# Declarative visualization authoring

This guide describes the versioned authoring contract introduced by the visualization stack. Use a fenced JSON block inside a standalone Markdoc tag. All three tags require version and non-empty alt. Semantic visual also requires engine="article-visual". See [design](design/declarative-visualization.md) for complete payload and security constraints; [catalog](../demo/src/sample-visualizations.md) has executable examples for all fifteen semantic types, the graphics primitives and six models. The parser is the authoritative executable contract.

## Choose a form

- Precise data lookup: Markdown table.
- Measured numeric series: chart, with units and source.
- Sequence, causal or structural relationships: visual.
- A custom diagram that cannot be expressed by the semantic types: graphics.
- A quantitative relationship worth manipulating: model.
- No visual if the text already communicates the relationship clearly.

Do not draw a causal arrow for an association, hide uncertainty, invent numerical scores, use arbitrary precision, or confuse a normalized distribution with a population count. Distinguish observed, illustrative and modeled data. State assumptions, units and scope. Explain conclusions in prose too.

## Validate

Use server-safe APIs from @hskksk/markdoc-react/server: parseVisualSpec(engine,version,alt,source), parseGraphicsSpec(version,alt,source), parseModelSpec(version,alt,source), validateDocumentVisualizations(markdocSource). Parsers return ok/spec or issues with path/code/message. The document validator returns issues with tag/version/line. The renderer falls back for invalid blocks rather than executing code or failing the entire article. Validate live tags, not literal Markdoc code examples.

## Review rubric

Score each dimension from 0 (fails) to 2 (meets): semantic fidelity; correct data/units/assumptions; selection of visual form; hierarchy and legibility; mobile/keyboard/alt accessibility; absence of unsupported fields/external resources; model boundary conditions. A critical error (invented fact, invalid input, unsafe code, misleading quantitative axis or unsupported version) blocks publication regardless of score. Check both light and dark themes and at 320px width. Inspect the actual preview, not just JSON.

## Failure cases

- A loop is not a v1 flow: use v2 cycle; don't silently drop the back edge.
- Missing observations are null, never 0.
- Quantitative decomposition must sum to total, with explicit residual.
- Visuals do not accept styling/coordinates; use graphics if spatial composition matters.
- Graphics paths are numeric M/L/Q/C/Z commands, no raw SVG, CSS, URL or JS.
- Models accept only the arithmetic grammar; no property access, assignment, user-defined functions, or I/O. Undefined results must be displayed as unavailable, not zero.
- A formula with circular dependencies or unknown references is an author-time failure.
- Slider defaults must lie on the step grid; do not use a real-world decision model without stated assumptions and appropriate external verification.

## Business processes (`process`)

A business process document describes participants, lanes, activities, and named connections. The same IDs connect the process diagram, data operations, and evidence references.

Use `{% process version="1" alt="…" %}` with a single `json` fence containing the document. See the [synthetic order process](design/business-process/examples/order-process.v1.json) for a complete payload. Reference IDs and revisions are opaque. Keep private records and evidence details in the host application's storage.

Use `validateDocumentVisualizations(markdocSource)` for line-numbered author errors and warnings. For untrusted plain JSON, `validateProcessDocument(value)` returns a validated document and structural warnings. Partial graphs can render with warnings. A shape or reference error renders the tag's alt text with a short fallback message.

For React, pass the validated document to `ProcessView`, or pass an untrusted value as `spec` to `Process`. For standalone reports, use `renderProcessHtml(model, { alt })` or `renderProcessSvg(model, { alt })` from `@hskksk/markdoc-react/process/server`. The HTML output includes a semantic table. Evidence selection callbacks receive the opaque evidence and model references for resolution by the host.

The Analysis tab displays supplied metric sets with their units, basis, scope, and period. Changes compares a supplied baseline revision, and Trace highlights connections explicitly observed in the chosen case.

For what-if values, call `evaluateProcessScenario(document, scenario)` from `@hskksk/markdoc-react/process/server`. Supply a Model DSL formula, optional parameter values, and the formula reference and metric metadata for each observation. The adapter returns a new metric set with `basis: 'scenario'`. Append it to the document's existing `metrics` to display it in Analysis alongside the supplied observations.

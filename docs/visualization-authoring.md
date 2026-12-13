# Declarative visualization authoring

What to write in `{% visual %}`, `{% graphics %}`, `{% model %}`, and `{% process %}` is the [`markdoc-visualization`](https://github.com/hskksk/agent-skills/tree/main/skills/markdoc-visualization) skill in [hskksk/agent-skills](https://github.com/hskksk/agent-skills).

Whether a document is accepted is decided by the parsers in this package. `parseVisualSpec`, `parseGraphicsSpec`, `parseModelSpec`, and `validateDocumentVisualizations` are exported from `@hskksk/markdoc-react/server`. Process documents use `validateProcessDocument` from `@hskksk/markdoc-react/process/server`. An invalid block falls back to the tag's alt text. The engines do not run arbitrary JavaScript or fetch external resources.

Library fixtures are in the [demo catalog](../demo/src/sample-visualizations.md). Notes for implementers stay in [the design](design/declarative-visualization.md) and [the process contract](design/business-process/README.md).

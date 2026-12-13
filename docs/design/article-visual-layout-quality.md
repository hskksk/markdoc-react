# Article Visual layout quality

The existing v1 semantic payload is unchanged. This is a renderer-only
correction shared by inline visual and section sidecars.

## Findings and corrections

- Flow used a generic arrow between entire layers, including misleading
  convergence and missing skip edges. Route each declared edge using
  deterministic node bounds, separate ports and orthogonal gap tracks.
  Skipping edges use an exterior channel, avoiding intervening boxes.
  Edge labels are numbered on the route and spelled out in a legend.
  Crossings can still occur in non-planar graphs; no artificial relation
  is added to avoid crossings.
- Hierarchy dropped fourth-level nodes and detached connectors in narrow
  slots. Use a recursive, left-aligned tree with local branch connectors.
- Interaction used different grid geometry for headers and lifelines,
  fixed-height rows and no self-message loop. Use one SVG coordinate
  system and height derived from the wrapped message.
- Comparison and matrix used absolute-positioned labels that could overlap
  content. Reserve grid cells for axes; on narrow comparison views place
  the axis in a separate row.
- Steps and timeline could wrap while keeping their old connector geometry.
  Use explicit connectors, vertical progression at narrow widths and
  horizontal short steps only where there is space.
- Cards use centered wrapping; funnel and labels can wrap without clipping.

The SVG layout is deterministic and does not require measuring DOM in SSR.
Wide diagrams intentionally scroll horizontally instead of shrinking text.
The old v1 schema and theme variables are retained. New v2-specific
layouts, graphics, model, and process notation are not part of this fix.

## Verification

Regression tests check exact edge sets, boundary ports, no traversal through
node interiors, deterministic positions, CJK wrapping, recursive hierarchy,
self messages and unique marker IDs. The demo gallery includes stress cases
with Japanese labels, disconnected nodes and skip edges.

Before ready-for-review: run pnpm typecheck, pnpm test, pnpm build and
regenerate the checked-in userscript. Inspect the demo at 320, 390, 768
and 1280 pixels, including light/dark and narrow sidecar placements.
Check edge crossings and label legibility; record any residual cases.

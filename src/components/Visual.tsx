import { useMarkdocRuntime } from '../context/MarkdocProvider'
import { SectionVisual } from '../section-visual/SectionVisual'
import { articleVisualEngine } from '../section-visual/engine'
import type { SectionVisualEnvelope, VisualEngineDefinition } from '../section-visual/types'

export function Visual({ visual, alt }: { visual?: SectionVisualEnvelope; alt?: string }) {
  const { theme } = useMarkdocRuntime()
  const fallbackAlt = typeof alt === 'string' && alt.trim() ? alt : 'Diagram unavailable'
  return visual
    ? <SectionVisual visual={visual} engines={[articleVisualEngine as VisualEngineDefinition<unknown>]} theme={theme} />
    : <aside className="article-visual-fallback" role="note"><p>{fallbackAlt}</p><p>Invalid or unsupported visualization.</p></aside>
}

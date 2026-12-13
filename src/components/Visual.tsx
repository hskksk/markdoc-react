import { useMarkdocRuntime } from '../context/MarkdocProvider'
import { SectionVisual } from '../section-visual/SectionVisual'
import { articleVisualEngine } from '../section-visual/engine'
import type { SectionVisualEnvelope, VisualEngineDefinition } from '../section-visual/types'

export function Visual({ visual, alt }: { visual?: SectionVisualEnvelope; alt?: string }) {
  const { theme } = useMarkdocRuntime()
  return visual
    ? <SectionVisual visual={visual} engines={[articleVisualEngine as VisualEngineDefinition<unknown>]} theme={theme} />
    : <aside className="article-visual-fallback" role="note"><p>{alt || 'Diagram unavailable'}</p><p>Invalid or unsupported visualization.</p></aside>
}

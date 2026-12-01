import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { MarkdocView } from '@hskksk/markdoc-react'
import {
  PREVIEW_HOST_ATTR,
  PREVIEW_LOAD_ERROR,
  findBlobFileName,
  findBlobSection,
  loadRawMarkdoc,
  markdocBlobTarget,
  pickRawUrl,
} from './preview-target'

export type PreviewMountStatus = 'rendered' | 'skipped' | 'waiting'

const sourceCache = new Map<string, string>()
let activeRoot: Root | null = null
let activeHost: HTMLElement | null = null

export function resetMarkdocPreviewState(): void {
  unmountMarkdocPreview()
  sourceCache.clear()
}

export function unmountMarkdocPreview(): void {
  activeRoot?.unmount()
  activeRoot = null
  activeHost = null
}

export async function mountMarkdocPreview(options: {
  doc: Document
  href: string
  rawButtonHref?: string | null
  fetchImpl?: typeof fetch
  stillCurrent?: () => boolean
}): Promise<PreviewMountStatus> {
  const target = markdocBlobTarget(options.href)
  if (!target) return 'skipped'

  const isCurrent = options.stillCurrent ?? (() => true)
  if (!isCurrent() || !blobReady(options.doc, target.fileName)) return 'waiting'

  const section = findBlobSection(options.doc)
  if (!section) return 'waiting'
  if (section.querySelector(`[${PREVIEW_HOST_ATTR}]`)) return 'rendered'

  const rawUrl = pickRawUrl(target, options.rawButtonHref)
  const fetchImpl = options.fetchImpl ?? fetch
  let source = sourceCache.get(rawUrl)
  if (source === undefined) {
    try {
      source = await loadRawMarkdoc(fetchImpl, rawUrl)
    } catch {
      if (!isCurrent() || !blobReady(options.doc, target.fileName)) return 'waiting'
      const latest = findBlobSection(options.doc)
      if (!latest) return 'waiting'
      renderInto(latest, <p>{PREVIEW_LOAD_ERROR}</p>)
      return 'rendered'
    }
    if (!isCurrent()) return 'waiting'
    sourceCache.set(rawUrl, source)
  }

  if (!isCurrent() || !blobReady(options.doc, target.fileName)) return 'waiting'
  const latest = findBlobSection(options.doc)
  if (!latest) return 'waiting'
  if (latest.querySelector(`[${PREVIEW_HOST_ATTR}]`)) return 'rendered'
  renderInto(latest, <MarkdocView source={source} />)
  return 'rendered'
}

function blobReady(doc: Document, fileName: string): boolean {
  return findBlobFileName(doc) === fileName && findBlobSection(doc) !== null
}

function renderInto(section: HTMLElement, node: ReactNode): void {
  const root = ensureRoot(section)
  flushSync(() => {
    root.render(node)
  })
}

function ensureRoot(section: HTMLElement): Root {
  if (activeHost?.isConnected && activeHost.parentElement === section && activeRoot) return activeRoot
  activeRoot?.unmount()
  section.replaceChildren()
  const host = section.ownerDocument.createElement('div')
  host.setAttribute(PREVIEW_HOST_ATTR, '')
  host.style.padding = '16px 24px 48px'
  host.style.maxWidth = '1012px'
  host.style.marginInline = 'auto'
  section.appendChild(host)
  activeHost = host
  activeRoot = createRoot(host)
  return activeRoot
}

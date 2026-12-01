/** Blob-page gate for the GitHub userscript. Raw URLs never match. */

export const MARKDOC_BLOB_EXTENSIONS = ['.mdoc', '.markdoc'] as const

export const MAX_RAW_CHARS = 1_000_000

export const PREVIEW_HOST_ATTR = 'data-markdoc-github-preview'

export const PREVIEW_LOAD_ERROR = 'Could not load this file for Markdoc preview.'

const GITHUB_HOST = 'github.com'

export interface MarkdocBlobTarget {
  fileName: string
  fallbackRawUrl: string
}

export function markdocBlobTarget(href: string): MarkdocBlobTarget | null {
  const url = parseHttpsGithub(href)
  if (!url) return null
  const parts = url.pathname.split('/')
  // ['', owner, repo, 'blob', ref, ...file]
  if (parts.length < 5 || parts[3] !== 'blob') return null
  if (!parts[1] || !parts[2]) return null

  const fileName = decodeSegment(parts[parts.length - 1] ?? '')
  if (!fileName || !isMarkdocFileName(fileName)) return null

  const rawParts = parts.map((part) => decodeSegment(part))
  rawParts[3] = 'raw'
  const raw = new URL(url.origin)
  raw.pathname = rawParts.join('/')
  return { fileName, fallbackRawUrl: raw.href }
}

export function isMarkdocFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  return MARKDOC_BLOB_EXTENSIONS.some((extension) => lower.endsWith(extension))
}

/**
 * Prefer GitHub's own raw-button href when it names the same file.
 * Never follow raw.githubusercontent.com or another host.
 */
export function pickRawUrl(target: MarkdocBlobTarget, rawButtonHref: string | null | undefined): string {
  if (!rawButtonHref) return target.fallbackRawUrl
  const button = parseHttpsGithub(rawButtonHref)
  if (!button || !isGithubRawPath(button.pathname, target.fileName)) return target.fallbackRawUrl
  button.search = ''
  button.hash = ''
  return button.href
}

export function readRawButtonHref(doc: Document, baseHref: string): string | null {
  const node = doc.querySelector('[data-testid="raw-button"]')
  const href = node?.getAttribute('href')
  if (!href) return null
  try {
    return new URL(href, baseHref).href
  } catch {
    return null
  }
}

export function findBlobFileName(doc: Document): string | null {
  const text = doc.querySelector('#file-name-id')?.textContent?.trim()
  return text || null
}

export function findBlobSection(doc: Document): HTMLElement | null {
  const section = doc.querySelector('section[aria-labelledby*="file-name-id"]')
  return section instanceof HTMLElement ? section : null
}

export async function loadRawMarkdoc(fetchImpl: typeof fetch, rawUrl: string): Promise<string> {
  // Do not read or display response.url. GitHub may redirect private files
  // through a URL that carries a short-lived token.
  const response = await fetchImpl(rawUrl, {
    credentials: 'same-origin',
    headers: { Accept: 'text/plain' },
  })
  if (!response.ok) throw new Error('raw request failed')
  if (isHtmlMediaType(response.headers.get('content-type'))) throw new Error('html response')
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_RAW_CHARS) throw new Error('too large')
  const text = stripBom(await response.text())
  if (text.length > MAX_RAW_CHARS) throw new Error('too large')
  if (looksLikeHtmlDocument(text)) throw new Error('html body')
  return text
}

function parseHttpsGithub(href: string): URL | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.hostname !== GITHUB_HOST) return null
  return url
}

function isGithubRawPath(pathname: string, fileName: string): boolean {
  const parts = pathname.split('/')
  if (parts.length < 5 || parts[3] !== 'raw') return false
  return decodeSegment(parts[parts.length - 1] ?? '') === fileName
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

function isHtmlMediaType(contentType: string | null): boolean {
  return (contentType ?? '').toLowerCase().includes('text/html')
}

function looksLikeHtmlDocument(text: string): boolean {
  const head = text.slice(0, 64).trimStart().toLowerCase()
  return head.startsWith('<!doctype html') || head.startsWith('<html')
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

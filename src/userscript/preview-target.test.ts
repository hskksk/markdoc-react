import { describe, expect, it } from 'vitest'
import {
  MAX_RAW_CHARS,
  findBlobFileName,
  findBlobSection,
  loadRawMarkdoc,
  markdocBlobTarget,
  pickRawUrl,
  readRawButtonHref,
} from './preview-target'

const blob = 'https://github.com/o/r/blob/main/notes.mdoc'
const target = markdocBlobTarget(blob)

describe('markdocBlobTarget', () => {
  it('renders markdoc extensions on blob URLs', () => {
    expect(markdocBlobTarget(blob)).toEqual({
      fileName: 'notes.mdoc',
      fallbackRawUrl: 'https://github.com/o/r/raw/main/notes.mdoc',
    })
    expect(markdocBlobTarget('https://github.com/o/r/blob/main/notes.markdoc')).toMatchObject({
      fileName: 'notes.markdoc',
    })
    expect(markdocBlobTarget('https://github.com/o/r/blob/main/Notes.MDOC')?.fileName).toBe('Notes.MDOC')
  })

  it('drops query and hash when building the raw URL', () => {
    expect(markdocBlobTarget('https://github.com/o/r/blob/main/notes.mdoc?plain=1#L4')).toEqual({
      fileName: 'notes.mdoc',
      fallbackRawUrl: 'https://github.com/o/r/raw/main/notes.mdoc',
    })
  })

  it('keeps a directory named raw on a blob URL', () => {
    expect(markdocBlobTarget('https://github.com/o/r/blob/main/raw/notes.mdoc')).toEqual({
      fileName: 'notes.mdoc',
      fallbackRawUrl: 'https://github.com/o/r/raw/main/raw/notes.mdoc',
    })
  })

  it('decodes the file name', () => {
    expect(markdocBlobTarget('https://github.com/o/r/blob/main/my%20note.mdoc')).toEqual({
      fileName: 'my note.mdoc',
      fallbackRawUrl: 'https://github.com/o/r/raw/main/my%20note.mdoc',
    })
  })

  it('keeps slashy branch names in the raw path', () => {
    expect(markdocBlobTarget('https://github.com/o/r/blob/feature/foo/a.mdoc')?.fallbackRawUrl).toBe(
      'https://github.com/o/r/raw/feature/foo/a.mdoc',
    )
  })

  it.each([
    'https://raw.githubusercontent.com/o/r/main/notes.mdoc',
    'https://github.com/o/r/raw/main/notes.mdoc',
    'https://github.com/o/r/raw/refs/heads/main/notes.mdoc',
    'https://github.com/o/r/blob/main/README.md',
    'https://github.com/o/r/blob/main/notes.mdoc.txt',
    'https://github.com/o/r/tree/main/notes.mdoc',
    'https://github.com/o/r/blame/main/notes.mdoc',
    'http://github.com/o/r/blob/main/notes.mdoc',
    'https://gist.github.com/o/id',
    'https://www.github.com/o/r/blob/main/notes.mdoc',
    'https://github.com.evil/o/r/blob/main/notes.mdoc',
    'not a url',
  ])('skips %s', (href) => {
    expect(markdocBlobTarget(href)).toBeNull()
  })
})

describe('pickRawUrl', () => {
  it('uses a same-file github.com raw button and strips the query', () => {
    expect(target).not.toBeNull()
    expect(
      pickRawUrl(target!, 'https://github.com/o/r/raw/refs/heads/main/notes.mdoc?plain=1#L2'),
    ).toBe('https://github.com/o/r/raw/refs/heads/main/notes.mdoc')
  })

  it('ignores raw.githubusercontent.com and other files', () => {
    expect(target).not.toBeNull()
    expect(pickRawUrl(target!, 'https://raw.githubusercontent.com/o/r/main/notes.mdoc')).toBe(
      target!.fallbackRawUrl,
    )
    expect(pickRawUrl(target!, 'https://github.com/o/r/raw/refs/heads/main/other.mdoc')).toBe(
      target!.fallbackRawUrl,
    )
    expect(pickRawUrl(target!, 'https://evil.example/raw/notes.mdoc')).toBe(target!.fallbackRawUrl)
    expect(pickRawUrl(target!, null)).toBe(target!.fallbackRawUrl)
  })
})

describe('blob dom', () => {
  it('reads the file name, section, and raw button', () => {
    document.body.innerHTML = `
      <h1 id="file-name-id">notes.mdoc</h1>
      <a data-testid="raw-button" href="/o/r/raw/refs/heads/main/notes.mdoc">Raw</a>
      <section aria-labelledby="file-name-id-wide file-name-id-mobile">code</section>
    `
    expect(findBlobFileName(document)).toBe('notes.mdoc')
    expect(findBlobSection(document)?.textContent).toContain('code')
    expect(readRawButtonHref(document, blob)).toBe(
      'https://github.com/o/r/raw/refs/heads/main/notes.mdoc',
    )
  })
})

describe('loadRawMarkdoc', () => {
  it('returns text and asks only for plain text', async () => {
    const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe('https://github.com/o/r/raw/main/notes.mdoc')
      expect(init?.credentials).toBe('same-origin')
      expect(init?.headers).toEqual({ Accept: 'text/plain' })
      return new Response('\uFEFF# Hello', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      })
    }
    await expect(loadRawMarkdoc(fetchImpl, 'https://github.com/o/r/raw/main/notes.mdoc')).resolves.toBe(
      '# Hello',
    )
  })

  it('rejects html, errors, and oversized bodies', async () => {
    const html = async () =>
      new Response('<!DOCTYPE html><html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    await expect(loadRawMarkdoc(html, 'https://github.com/o/r/raw/main/notes.mdoc')).rejects.toThrow('html')

    const missing = async () => new Response('nope', { status: 404 })
    await expect(loadRawMarkdoc(missing, 'https://github.com/o/r/raw/main/notes.mdoc')).rejects.toThrow(
      'raw request failed',
    )

    const huge = async () =>
      new Response('x', { status: 200, headers: { 'content-length': String(MAX_RAW_CHARS + 1) } })
    await expect(loadRawMarkdoc(huge, 'https://github.com/o/r/raw/main/notes.mdoc')).rejects.toThrow(
      'too large',
    )
  })
})

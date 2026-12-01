import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PREVIEW_HOST_ATTR, PREVIEW_LOAD_ERROR } from './preview-target'
import { mountMarkdocPreview, resetMarkdocPreviewState } from './mount-preview'

const href = 'https://github.com/o/r/blob/main/notes.mdoc'
const rawUrl = 'https://github.com/o/r/raw/main/notes.mdoc'
const source = ['# Hello', '', '{% callout type="warning" %}', 'Careful now', '{% /callout %}'].join('\n')

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(async () => {
  await act(async () => {
    resetMarkdocPreviewState()
  })
  document.body.innerHTML = ''
})

function page(fileName = 'notes.mdoc') {
  document.body.innerHTML = `
    <h1 id="file-name-id">${fileName}</h1>
    <section aria-labelledby="file-name-id-wide file-name-id-mobile"><div>source</div></section>
  `
}

function textResponse(body: string, status = 200, type = 'text/plain') {
  return new Response(body, { status, headers: { 'content-type': type } })
}

async function mount(options: Parameters<typeof mountMarkdocPreview>[0]) {
  let status: Awaited<ReturnType<typeof mountMarkdocPreview>> = 'waiting'
  await act(async () => {
    status = await mountMarkdocPreview(options)
  })
  return status
}

function previewHeading() {
  return document.querySelector(`[${PREVIEW_HOST_ATTR}] h1`)
}

describe('mountMarkdocPreview', () => {
  it('renders a blob page through MarkdocView', async () => {
    page()
    const fetchImpl = vi.fn(async () => textResponse(source))
    const status = await mount({ doc: document, href, fetchImpl })

    expect(status).toBe('rendered')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl).toHaveBeenCalledWith(rawUrl, expect.objectContaining({ credentials: 'same-origin' }))
    expect(previewHeading()?.textContent).toBe('Hello')
    expect(document.querySelector('[data-callout-type="warning"]')).not.toBeNull()
    expect(document.querySelector(`[${PREVIEW_HOST_ATTR}]`)).not.toBeNull()
    expect(document.body.textContent).not.toContain(rawUrl)
  })

  it('does not fetch again while the preview is mounted', async () => {
    page()
    const fetchImpl = vi.fn(async () => textResponse(source))
    await mount({ doc: document, href, fetchImpl })
    const status = await mount({ doc: document, href, fetchImpl })
    expect(status).toBe('rendered')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('reuses the loaded source if GitHub replaces the section', async () => {
    page()
    const fetchImpl = vi.fn(async () => textResponse(source))
    await mount({ doc: document, href, fetchImpl })
    page()
    const status = await mount({ doc: document, href, fetchImpl })
    expect(status).toBe('rendered')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(previewHeading()?.textContent).toBe('Hello')
  })

  it('prefers the raw button when it names the same file', async () => {
    page()
    const button = 'https://github.com/o/r/raw/refs/heads/main/notes.mdoc'
    const fetchImpl = vi.fn(async () => textResponse('# From ref\n'))
    await mount({ doc: document, href, rawButtonHref: button, fetchImpl })
    expect(fetchImpl).toHaveBeenCalledWith(button, expect.anything())
  })

  it('does nothing for raw URLs and ordinary markdown', async () => {
    page()
    const fetchImpl = vi.fn()
    expect(
      await mount({
        doc: document,
        href: 'https://github.com/o/r/raw/main/notes.mdoc',
        fetchImpl,
      }),
    ).toBe('skipped')
    expect(
      await mount({
        doc: document,
        href: 'https://raw.githubusercontent.com/o/r/main/notes.mdoc',
        fetchImpl,
      }),
    ).toBe('skipped')
    expect(
      await mount({
        doc: document,
        href: 'https://github.com/o/r/blob/main/README.md',
        fetchImpl,
      }),
    ).toBe('skipped')
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(document.querySelector('section')?.textContent).toContain('source')
  })

  it('waits until the heading matches the blob file', async () => {
    page('README.md')
    const fetchImpl = vi.fn()
    expect(await mount({ doc: document, href, fetchImpl })).toBe('waiting')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('shows a fixed message when the raw response is html', async () => {
    page()
    const fetchImpl = vi.fn(async () => textResponse('<!DOCTYPE html><html>secret</html>', 200, 'text/html'))
    const status = await mount({ doc: document, href, fetchImpl })
    expect(status).toBe('rendered')
    expect(document.body.textContent).toContain(PREVIEW_LOAD_ERROR)
    expect(document.body.textContent).not.toContain('secret')
    expect(document.querySelector('.markdoc-root')).toBeNull()
  })
})

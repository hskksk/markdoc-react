import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MARKDOC_BLOB_EXTENSIONS } from './preview-target'
import { userscriptBanner } from './metadata'

describe('userscriptBanner', () => {
  const banner = userscriptBanner()
  const lines = banner.split('\n')

  it('is a userscript header for blob pages', () => {
    expect(lines[0]).toBe('// ==UserScript==')
    expect(banner).toContain('// ==/UserScript==')
    const match = lines.find((line) => line.startsWith('// @match'))
    const exclude = lines.find((line) => line.startsWith('// @exclude'))
    expect(match).toBe('// @match        https://github.com/*/*/blob/*')
    expect(exclude).toContain('/raw/')
    expect(match).not.toContain('raw.githubusercontent.com')
    expect(banner).toContain('@grant        none')
  })

  it('names each Markdoc extension and the install step', () => {
    for (const extension of MARKDOC_BLOB_EXTENSIONS) {
      expect(banner).toContain(extension)
    }
    expect(banner).toContain('Tampermonkey')
    expect(banner).toContain('Greasemonkey')
    expect(banner).toContain('MarkdocView')
    expect(banner).toContain('raw.githubusercontent.com')
  })

  it('matches the committed installable script', () => {
    const file = readFileSync('userscript/github-markdoc.user.js', 'utf8')
    expect(file.startsWith(userscriptBanner())).toBe(true)
    expect(file).toContain('markdoc-root')
  })
})

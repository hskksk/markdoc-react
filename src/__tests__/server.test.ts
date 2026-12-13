import Markdoc from '@markdoc/markdoc'
import { describe, expect, it } from 'vitest'
import {
  builtinNodes,
  builtinTags,
  childText,
  createFenceSchema,
  createMarkdocConfig,
  parseArticleVisualSpecV1,
  parseVisualSpec,
  GRAPHICS_LIMITS,
  parseGraphicsSpec,
  slugify,
  validateArticleVisualSpecV1,
} from '../server'

describe('server entry', () => {
  it('exposes the built-in schema and config helpers', () => {
    expect(builtinTags.callout).toBeDefined()
    expect(builtinTags.graphics).toBeDefined()
    expect(builtinNodes.heading).toBeDefined()
    expect(GRAPHICS_LIMITS.nodes).toBe(200)
    expect(parseGraphicsSpec('1', 'scene', JSON.stringify({ viewBox: [0, 0, 10, 10], elements: [{ type: 'rect', width: 1, height: 1 }] })).ok).toBe(true)
    expect(typeof createFenceSchema).toBe('function')
    expect(slugify('Hello World')).toBe('hello-world')
    expect(childText({ props: { children: ['server', ' ', 'safe'] } })).toBe('server safe')
  })

  it('transforms a document to a renderable tree without React', () => {
    const config = createMarkdocConfig()
    const ast = Markdoc.parse('# Hello\n\n{% callout type="warning" %}\nCareful\n{% /callout %}')
    const content = Markdoc.transform(ast, config)
    const html = Markdoc.renderers.html(content)

    expect(html).toContain('Hello')
    expect(html).toContain('Careful')
    expect(html).toContain('warning')
  })

  it('honors the fence tag mode from the shared config', () => {
    const config = createMarkdocConfig(undefined, { fenceTags: 'off' })
    const ast = Markdoc.parse('```ts\n{% callout %}hi{% /callout %}\n```')
    const html = Markdoc.renderers.html(Markdoc.transform(ast, config))

    expect(html).not.toContain('<Callout')
    expect(html).toContain('{% callout %}')
  })

  it('exposes the Article Visual parser and schema helper', () => {
    const errors: string[] = []
    const spec = { type: 'cards', title: 't', items: [{ label: 'A' }, { label: 'B' }] }

    expect(validateArticleVisualSpecV1(spec, errors)).toBe(true)
    expect(errors).toEqual([])
    expect(parseArticleVisualSpecV1(spec).ok).toBe(true)
    expect(parseVisualSpec('article-visual', '1', 'alt', JSON.stringify(spec)).ok).toBe(true)
    expect(parseVisualSpec('article-visual', '2', 'alt', JSON.stringify(spec)).ok).toBe(true)
    expect(parseVisualSpec('article-visual', '99', 'alt', JSON.stringify(spec)).ok).toBe(false)
  })

  it('transforms a visual tag into serializable props without React', () => {
    const config = createMarkdocConfig()
    const source = [
      '{% visual engine="article-visual" version="1" alt="Summary" %}',
      '```json',
      JSON.stringify({
        type: 'flow',
        title: 'Flow',
        nodes: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
          { id: 'c', label: 'C' },
        ],
        edges: [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'c' },
        ],
      }),
      '```',
      '{% /visual %}',
    ].join('\n')

    const content = Markdoc.transform(Markdoc.parse(source), config)
    const visual = (content as { children: { name?: string; attributes: Record<string, unknown> }[] }).children
      .find((child) => child.name === 'Visual')

    expect(visual).toBeDefined()
    expect(visual?.attributes.visual).toMatchObject({
      engine: 'article-visual',
      engineVersion: '1',
      alt: 'Summary',
    })
    expect(JSON.parse(JSON.stringify(visual?.attributes))).toEqual(visual?.attributes)
  })

  it('falls back to alt on invalid inline visual content', () => {
    const config = createMarkdocConfig()
    const source = [
      '{% visual engine="article-visual" version="1" alt="Summary" %}',
      '```json',
      '{"type":"cards","title":"t","items":[{"label":"only one"}]}',
      '```',
      '{% /visual %}',
    ].join('\n')

    const content = Markdoc.transform(Markdoc.parse(source), config)
    const visual = (content as { children: { name?: string; attributes: Record<string, unknown> }[] }).children
      .find((child) => child.name === 'Visual')

    expect(visual?.attributes).toEqual({ alt: 'Summary' })
  })
})

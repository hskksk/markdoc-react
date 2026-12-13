import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist')
const entry = resolve(dist, 'index.js')
const serverEntry = resolve(dist, 'server.js')

await mkdir(dist, { recursive: true })
const visualCss = await readFile(resolve(root, 'src/article-visual-board.css'), 'utf8')
const baseCss = await readFile(resolve(root, 'src/markdoc.css'), 'utf8')
// `styles.css` is a single file for consumers and the userscript, so inline the
// visual stylesheet instead of emitting a relative `@import` that breaks when
// the CSS is bundled or injected onto another origin.
await writeFile(
  resolve(dist, 'markdoc.css'),
  `/* Article Visual engine (section-visuals sidecar) */\n${visualCss}\n${baseCss}`,
)
await copyFile(resolve(root, 'src/article-visual-board.css'), resolve(dist, 'article-visual-board.css'))

const source = await readFile(entry, 'utf8')
if (!source.startsWith('"use client"')) {
  await writeFile(entry, `"use client";\n${source}`)
}

// The `/server` entry must stay free of the client boundary so RSC and other
// server runtimes can call `createMarkdocConfig` without pulling in React.
const reactImport = /^(?:react|react-dom)(?:\/|$)/
const moduleSpecifier = /\b(?:from\s*|import\s*\(\s*|require\s*\(\s*|import\s*)['"]([^'"]+)['"]/g

async function assertServerSafe(file, { entry = false, seen = new Set() } = {}) {
  if (seen.has(file)) return
  seen.add(file)
  const code = await readFile(file, 'utf8')
  if (entry && code.startsWith('"use client"')) {
    throw new Error('dist/server.js must not start with "use client"')
  }
  for (const match of code.matchAll(moduleSpecifier)) {
    const specifier = match[1]
    if (reactImport.test(specifier)) {
      throw new Error(`${file} must not import ${specifier}`)
    }
    if (specifier.startsWith('.')) {
      await assertServerSafe(resolve(dirname(file), specifier), { seen })
    }
  }
}

await assertServerSafe(serverEntry, { entry: true })
await assertServerSafe(resolve(dist, 'section-visual-server.js'), { entry: true })

// Resolve the public package subpath as consumers do, rather than relying only
// on the expected dist filename. Avoid evaluating external CJS dependencies.
const resolvedServerEntry = import.meta.resolve('@hskksk/markdoc-react/server')
if (resolvedServerEntry !== pathToFileURL(serverEntry).href) {
  throw new Error(`@hskksk/markdoc-react/server must resolve to ${serverEntry}`)
}

const serverTypes = await readFile(resolve(dist, 'server.d.ts'), 'utf8')
if (/['"]react(?:-dom)?(?:\/[^'"]*)?['"]/.test(serverTypes)) {
  throw new Error('dist/server.d.ts must not import react or react-dom')
}

const sectionVisualTypes = await readFile(resolve(dist, 'section-visual-server.d.ts'), 'utf8')
if (/['"]react(?:-dom)?(?:\/[^'"]*)?['"]/.test(sectionVisualTypes)) {
  throw new Error('dist/section-visual-server.d.ts must not import react or react-dom')
}

const bundledCss = await readFile(resolve(dist, 'markdoc.css'), 'utf8')
if (!bundledCss.includes('.article-visual') || /@import\s+['"][^'"]*article-visual-board\.css['"]/.test(bundledCss)) {
  throw new Error('dist/markdoc.css must inline the Article Visual styles')
}

await copyFile(resolve(root, 'src/process/process-v1.schema.json'), resolve(dist, 'process-v1.schema.json'))
await assertServerSafe(resolve(dist, 'process-server.js'), { entry: true })
const processTypes = await readFile(resolve(dist, 'process-server.d.ts'), 'utf8')
if (/['"]react(?:-dom)?(?:\/[^'"]*)?['"]/.test(processTypes)) throw new Error('process server types must not import React')
if (import.meta.resolve('@hskksk/markdoc-react/process/server') !== pathToFileURL(resolve(dist, 'process-server.js')).href) throw new Error('process server entry resolution failed')

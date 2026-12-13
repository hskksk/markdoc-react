import { readFile, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig } from 'tsup'
import { userscriptBanner } from '../src/userscript/metadata'

const builtName = 'github-markdoc.user.global.js'
const installName = 'github-markdoc.user.js'

export default defineConfig({
  entry: { 'github-markdoc.user': 'src/userscript/main.tsx' },
  format: ['iife'],
  globalName: 'GithubMarkdocPreview',
  outDir: 'userscript',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  sourcemap: false,
  clean: false,
  dts: false,
  splitting: false,
  treeshake: true,
  injectStyle: true,
  noExternal: [/^react(-dom)?($|\/)/, '@markdoc/markdoc'],
  env: { NODE_ENV: 'production' },
  esbuildOptions(options) {
    options.legalComments = 'none'
    options.alias = {
      '@hskksk/markdoc-react': resolve('src/index.ts'),
    }
  },
  async onSuccess() {
    // Esbuild places a banner inside the IIFE. Managers only read
    // ==UserScript== when it is the first text in the file.
    const banner = userscriptBanner()
    const from = resolve('userscript', builtName)
    const to = resolve('userscript', installName)
    const code = (await readFile(from, 'utf8')).replace(banner, '')
    if (!code.includes('.article-visual') || /@import\s*["'][^"']*article-visual-board\.css/.test(code)) {
      throw new Error('userscript must inline the Article Visual styles with no relative @import')
    }
    await writeFile(to, `${banner}${code}`)
    if (from !== to) await unlink(from)
  },
})

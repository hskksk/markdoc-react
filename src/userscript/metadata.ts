import { MARKDOC_BLOB_EXTENSIONS } from './preview-target'

export function userscriptBanner(): string {
  const extensions = MARKDOC_BLOB_EXTENSIONS.join(', ')
  return [
    '// ==UserScript==',
    '// @name         GitHub Markdoc preview',
    '// @namespace    https://github.com/hskksk/markdoc-react',
    '// @version      0.1.0',
    `// @description  Render ${extensions} on GitHub blob pages`,
    '// @match        https://github.com/*/*/blob/*',
    '// @exclude      https://github.com/*/*/raw/*',
    '// @run-at       document-idle',
    '// @grant        none',
    '// @noframes',
    '// ==/UserScript==',
    '//',
    '// Install: Tampermonkey or Greasemonkey. Open this file with the Raw',
    '// button and accept the install prompt.',
    `// Renders ${extensions} on github.com blob pages with MarkdocView.`,
    '// raw.githubusercontent.com and /raw/ pages are left unchanged.',
    '',
  ].join('\n')
}

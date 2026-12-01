import { readRawButtonHref, markdocBlobTarget } from './preview-target'
import { mountMarkdocPreview, unmountMarkdocPreview } from './mount-preview'

const FLAG = '__hskkskMarkdocGithubPreview'
const ATTEMPTS = 20
const ATTEMPT_MS = 200

type FlaggedWindow = Window & { [FLAG]?: boolean }

export function startGithubMarkdocPreview(win: Window = window): void {
  try {
    if (win.top !== win) return
  } catch {
    return
  }
  const flagged = win as FlaggedWindow
  if (flagged[FLAG]) return
  flagged[FLAG] = true

  let epoch = 0
  const tick = () => {
    const generation = ++epoch
    const href = win.location.href
    if (!markdocBlobTarget(href)) {
      unmountMarkdocPreview()
      return
    }
    void watch(generation, href)
  }

  const watch = async (generation: number, href: string) => {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      if (epoch !== generation || win.location.href !== href) return
      await mountMarkdocPreview({
        doc: win.document,
        href,
        rawButtonHref: readRawButtonHref(win.document, href),
        fetchImpl: win.fetch.bind(win),
        stillCurrent: () => epoch === generation && win.location.href === href,
      })
      await wait(ATTEMPT_MS)
    }
  }

  tick()
  win.addEventListener('popstate', tick)
  win.addEventListener('turbo:load', tick)
  win.document.addEventListener('soft-nav:end', tick)

  const pushState = win.history.pushState.bind(win.history)
  const replaceState = win.history.replaceState.bind(win.history)
  win.history.pushState = (...args: Parameters<History['pushState']>) => {
    pushState(...args)
    tick()
  }
  win.history.replaceState = (...args: Parameters<History['replaceState']>) => {
    replaceState(...args)
    tick()
  }

  let seen = win.location.href
  const observer = new MutationObserver(() => {
    if (win.location.href === seen) return
    seen = win.location.href
    tick()
  })
  observer.observe(win.document.documentElement, { childList: true, subtree: true })
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

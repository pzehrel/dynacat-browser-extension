// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { renderableHTML } from '../src/html'

const source = new URL('https://dashboard.test/dash/home')
const cases = [2, 3, 5].flatMap(tabCount =>
  ['sse', 'lazy', 'nested lazy'].flatMap(update =>
    Array.from({ length: tabCount - 1 }, (_, index) => ({ tabCount, update, selected: index + 1 }))))

function group(tabCount: number, text: string, lazy = false) {
  const tabs = Array.from({ length: tabCount }, (_, i) => `
    <button class="widget-group-title" id="widget-4-tab-${i}" aria-controls="widget-4-panel-${i}" role="tab" aria-selected="${i === 0}">${i}</button>
  `).join('')
  const panels = Array.from({ length: tabCount }, (_, i) => `
    <div class="widget-group-content" id="widget-4-panel-${i}" aria-labelledby="widget-4-tab-${i}" role="tabpanel" aria-hidden="${i !== 0}">${text} ${i}</div>
  `).join('')
  return `<div class="widget widget-type-group" data-widget-id="4" ${lazy ? 'data-lazy-load="true"' : ''}>
    <div class="widget-content">
      <div class="widget-group-header"><div class="widget-header" role="tablist">${tabs}</div></div>
      <div class="widget-group-contents">${panels}</div>
    </div>
  </div>`
}

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetModules()
})

it.each(cases)('preserves selected tab $selected of $tabCount during $update refresh', async ({ tabCount, update, selected }) => {
  vi.useFakeTimers()
  vi.stubGlobal('ResizeObserver', class {})
  document.body.innerHTML = '<main id="page"><div id="page-content"></div></main>'
  const { initializeDashboard } = await import('../src/vendor/js/page.js')
  const markup = (text: string) => {
    const lazy = text === 'Initial'
    if (update === 'nested lazy') {
      return `<div class="widget" data-widget-id="8" ${lazy ? 'data-lazy-load="true"' : ''}><div class="widget-content">${group(tabCount, text)}</div></div>`
    }
    return group(tabCount, text, lazy && update === 'lazy')
  }
  const changed = markup('Updated')
  let deliver: ((widgetId: string, html: string) => void) | undefined
  let respondToWidget!: (response: Response) => void
  const widgetResponse = new Promise<Response>((resolve) => {
    respondToWidget = resolve
  })

  await initializeDashboard({ slug: 'home', theme: 'default', updateInterval: 0, dynamicUpdateEnabled: true }, {
    request: path => path === 'pages/home/content/'
      ? Promise.resolve(new Response(markup('Initial')))
      : widgetResponse,
    parseHTML: html => renderableHTML(html, source),
    resolveURL: () => null,
    originalPage: source.href,
    storagePrefix: source.origin,
    reportError: (error) => {
      throw error
    },
    onWidgetUpdates: (onUpdate) => {
      deliver = onUpdate
    },
  })

  const tab = () => document.querySelector<HTMLButtonElement>(`#widget-4-tab-${selected}`)!
  const panel = () => document.querySelector<HTMLElement>(`#widget-4-panel-${selected}`)!
  tab().click()
  expect(tab().getAttribute('aria-selected')).toBe('true')
  if (update === 'sse') deliver?.('4', changed)
  else respondToWidget(new Response(changed))
  await vi.advanceTimersByTimeAsync(0)

  expect(panel().textContent).toBe(`Updated ${selected}`)
  expect(panel().getAttribute('aria-hidden')).toBe('false')
  expect(tab().getAttribute('aria-selected')).toBe('true')
  expect(document.querySelectorAll('[role="tab"][aria-selected="true"]')).toHaveLength(1)
})

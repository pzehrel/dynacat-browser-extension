// @vitest-environment jsdom

import { readFile } from 'node:fs/promises'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { storageKey } from '../src/server'
import { settingsRevisionKey } from '../src/settings'

const [html, catalog] = await Promise.all([
  readFile('index.html', 'utf8'),
  readFile('public/_locales/en/messages.json', 'utf8'),
])
const messages = JSON.parse(catalog) as Record<string, { message: string }>

function frame() {
  return document.querySelector<HTMLIFrameElement>('#dynacat-view')!
}

function mockBrowser(saved: unknown, permission: Promise<boolean>, origin = 'chrome-extension://dynacat-test') {
  const contains = vi.fn().mockReturnValue(permission)
  const onChanged = vi.fn<typeof chrome.storage.onChanged.addListener>()
  const fetch = vi.fn()
  vi.stubGlobal('chrome', {
    i18n: { getMessage: (key: string) => messages[key]?.message ?? '' },
    runtime: { getURL: (path: string) => `${origin}/${path}` },
    storage: {
      local: { get: vi.fn().mockResolvedValue({ [storageKey]: saved }) },
      onChanged: { addListener: onChanged },
    },
    permissions: {
      contains,
      onRemoved: { addListener: vi.fn() },
    },
  })
  vi.stubGlobal('fetch', fetch)
  return { contains, onChanged, fetch }
}

beforeEach(() => {
  vi.resetModules()
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

const frameAddresses = [
  ['https://dynacat.test', 'https://dynacat.test/', 'https://dynacat.test:443/*', 'https://dynacat.test/*'],
  ['http://192.0.2.1:8080/dashboard', 'http://192.0.2.1:8080/dashboard/', 'http://192.0.2.1:8080/*', 'http://192.0.2.1/*'],
  ['http://[::1]:8080/a/b/', 'http://[::1]:8080/a/b/', 'http://[::1]:8080/*', 'http://[::1]/*'],
].flatMap(([saved, target, chromium, firefox]) => [
  { saved, target, pattern: chromium, origin: 'chrome-extension://dynacat-test' },
  { saved, target, pattern: firefox, origin: 'moz-extension://26c2bfb8-d127-41b0-9459-ab47a2a08974' },
])

it.each(frameAddresses)('displays $saved on $origin after access is confirmed', async ({ saved, target, pattern, origin }) => {
  let grant!: (allowed: boolean) => void
  const permission = new Promise<boolean>((resolve) => {
    grant = resolve
  })
  const browser = mockBrowser(saved, permission, origin)

  await import('../src/newtab')
  await vi.waitFor(() => expect(browser.contains).toHaveBeenCalledWith({ origins: [pattern] }))
  expect(frame().hasAttribute('src')).toBe(false)
  expect(frame().hidden).toBe(true)

  grant(true)
  await vi.waitFor(() => expect(frame().getAttribute('src')).toBe(target))
  expect(frame().hidden).toBe(false)
  expect(browser.fetch).not.toHaveBeenCalled()
})

it.each([
  [undefined, 'serverSetupRequired'],
  ['file:///tmp/dashboard', 'serverSetupRequired'],
  ['https://dynacat.test', 'serverPermissionRequired'],
])('leaves the viewer closed and shows a localized status for %s', async (saved, key) => {
  const browser = mockBrowser(saved, Promise.resolve(false))

  await import('../src/newtab')
  await vi.waitFor(() => expect(document.querySelector<HTMLElement>('#connection-status')?.hidden).toBe(false))
  expect(document.querySelector('#status-message')?.textContent).toBe(messages[key]!.message)
  expect(frame().hasAttribute('src')).toBe(false)
  expect(frame().hidden).toBe(true)
  expect(browser.fetch).not.toHaveBeenCalled()
})

it.each([storageKey, settingsRevisionKey])('ignores an in-flight permission check after %s changes', async (key) => {
  let grant!: (allowed: boolean) => void
  const permission = new Promise<boolean>((resolve) => {
    grant = resolve
  })
  const browser = mockBrowser('https://dynacat.test', permission)
  const reload = vi.fn()
  vi.stubGlobal('window', { location: { reload } })

  await import('../src/newtab')
  await vi.waitFor(() => expect(browser.contains).toHaveBeenCalledOnce())
  const [listener] = browser.onChanged.mock.calls[0]!
  listener({ [key]: {} }, 'local')
  expect(reload).toHaveBeenCalledOnce()

  grant(true)
  await permission
  expect(frame().hasAttribute('src')).toBe(false)
})

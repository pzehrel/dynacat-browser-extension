// @vitest-environment jsdom

import { readFile } from 'node:fs/promises'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { storageKey } from '../src/server'

const [html, css] = await Promise.all([
  readFile('popup.html', 'utf8'),
  readFile('src/popup.css', 'utf8'),
])
const body = new DOMParser().parseFromString(html, 'text/html').body.innerHTML
const style = document.createElement('style')
style.textContent = css

beforeAll(() => document.head.append(style))
afterAll(() => style.remove())
beforeEach(() => {
  vi.resetModules()
  document.documentElement.lang = ''
  document.body.innerHTML = body
})
afterEach(() => vi.unstubAllGlobals())

const states = [false, true].flatMap((configured) => {
  return ['loading', 'ready', 'invalid'].map(state => ({ configured, state }))
})

it.each(states)('keeps light backgrounds when configured=$configured and $state', ({ configured, state }) => {
  const fieldset = document.querySelector<HTMLFieldSetElement>('#server-settings')!
  const address = document.querySelector<HTMLInputElement>('#server-address')!
  fieldset.disabled = state === 'loading'
  address.value = configured ? 'https://dynacat.example.com' : ''
  if (state === 'invalid') address.setAttribute('aria-invalid', 'true')

  const scheme = getComputedStyle(document.documentElement).colorScheme
  expect(scheme.split(/\s+/).sort()).toEqual(['light', 'only'])

  for (const element of [document.body, address]) {
    const background = getComputedStyle(element).backgroundColor
    const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(background)?.slice(1).map(Number)
    expect(channels?.every(channel => channel >= 224), `${element.tagName} background: ${background}`).toBe(true)
  }
})

const languages = [
  { locale: 'en', title: 'Dynacat Settings', confirmation: 'Saved.' },
  { locale: 'zh_CN', title: 'Dynacat 设置', confirmation: '已保存。' },
  { locale: 'zh_TW', title: 'Dynacat 設定', confirmation: '已儲存。' },
]
const savedAddresses = [undefined, 'invalid', 'https://dynacat.example.com', 'http://[2001:db8::1]:8080/dynacat']
const saveCases = languages.flatMap(language => savedAddresses.map(saved => ({ ...language, saved })))

it.each(saveCases)(
  'localizes the $locale settings and keeps the instructions link when the stored address is $saved',
  async ({ locale, title, confirmation, saved }) => {
    const messages = JSON.parse(await readFile(`public/_locales/${locale}/messages.json`, 'utf8')) as Record<string, { message: string }>
    vi.stubGlobal('chrome', {
      i18n: { getMessage: (key: string) => messages[key]?.message ?? '' },
      storage: { local: { get: vi.fn().mockResolvedValue({ [storageKey]: saved }) } },
      permissions: { contains: vi.fn().mockResolvedValue(true) },
      runtime: {
        getURL: (path: string) => `chrome-extension://dynacat-test/${path}`,
        sendMessage: vi.fn().mockResolvedValue('saved'),
      },
    })

    const link = document.querySelector<HTMLAnchorElement>('.viewer-actions a')!
    const initialLink = { href: link.href, hidden: link.hidden }
    const readmeLink = {
      href: 'https://github.com/pzehrel/dynacat-browser-extension/blob/main/README.md',
      hidden: false,
    }

    await import('../src/popup')
    const fields = document.querySelector<HTMLFieldSetElement>('#server-settings')!
    await vi.waitFor(() => expect(fields.disabled).toBe(false))
    expect(document.querySelector('h1')?.textContent).toBe(title)
    expect(document.documentElement.lang).toBe(locale.replace('_', '-'))
    expect(link).toMatchObject(readmeLink)
    expect(initialLink).toEqual(readmeLink)

    const address = document.querySelector<HTMLInputElement>('#server-address')!
    address.value = 'https://other.example.com/dynacat'
    document.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => {
      expect(document.querySelector('[role="status"]')?.textContent).toBe(confirmation)
    })
    expect(link).toMatchObject(readmeLink)
  },
)

const firefoxAddresses = ['https://dash.example', 'http://dash.example:8080/dash', 'http://[::1]:8443/other/dash']
const firefoxSaves = firefoxAddresses.flatMap(server => [false, true].map(allow => ({ server, allow })))
const english = JSON.parse(await readFile('public/_locales/en/messages.json', 'utf8')) as Record<string, { message: string }>

it.each(firefoxSaves)('requests Firefox host access from the save gesture for $server with allow=$allow', async ({ server, allow }) => {
  let gesture = false
  const stored: Record<string, unknown> = { [storageKey]: 'https://old.example' }
  const { protocol, hostname } = new URL(server)
  const pattern = `${protocol}//${hostname}/*`
  const grants = new Set(['https://old.example/*'])
  vi.stubGlobal('chrome', {
    i18n: { getMessage: (key: string) => english[key]?.message ?? '' },
    storage: {
      local: {
        get: async () => ({ ...stored }),
        set: async (changes: Record<string, unknown>) => { Object.assign(stored, changes) },
      },
    },
    permissions: {
      request: async ({ origins: [origin] }: { origins: string[] }) => {
        if (!gesture) throw new Error('User gesture required')
        if (allow && origin) grants.add(origin)
        return allow
      },
      contains: async ({ origins }: { origins: string[] }) => origins.every(origin => grants.has(origin)),
      remove: async ({ origins }: { origins: string[] }) => origins.every(origin => grants.delete(origin)),
    },
    runtime: {
      getURL: (path: string) => `moz-extension://26c2bfb8-d127-41b0-9459-ab47a2a08974/${path}`,
      sendMessage: async () => 'failed',
    },
  })
  vi.stubGlobal('navigator', { locks: { request: (_: string, save: () => unknown) => save() } })

  await import('../src/popup')
  await vi.waitFor(() => expect(document.querySelector<HTMLFieldSetElement>('fieldset')!.disabled).toBe(false))
  document.querySelector<HTMLInputElement>('#server-address')!.value = server
  gesture = true
  document.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  gesture = false

  await vi.waitFor(() => expect(document.querySelector('[role="status"]')?.textContent).toBe(allow ? 'Saved.' : 'Access was not granted.'))
  expect(stored[storageKey]).toBe(allow ? server : 'https://old.example')
  expect([...grants]).toEqual([allow ? pattern : 'https://old.example/*'])
})

it.each([
  'chrome-extension://dynacat-test',
  'moz-extension://26c2bfb8-d127-41b0-9459-ab47a2a08974',
  'moz-extension://81add07a-def5-4e9b-b4e3-f3265192cba1',
])('copies the address of this extension instance on %s', async (origin) => {
  let clipboard = ''
  vi.stubGlobal('navigator', {
    clipboard: {
      writeText: async (value: string) => { clipboard = value },
    },
  })
  vi.stubGlobal('chrome', {
    i18n: { getMessage: (key: string) => english[key]?.message ?? '' },
    runtime: { id: origin.startsWith('moz') ? 'dynacat@example.test' : 'dynacat-test', getURL: (path: string) => `${origin}/${path}` },
    storage: { local: { get: async () => ({}) } },
  })

  await import('../src/popup')
  document.querySelector<HTMLButtonElement>('#copy-address')!.click()
  await vi.waitFor(() => expect(clipboard).toBe(origin))
})

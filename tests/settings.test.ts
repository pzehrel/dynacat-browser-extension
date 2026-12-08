import { afterEach, expect, it, vi } from 'vitest'
import { parseServer, storageKey } from '../src/server'
import { saveServer, saveServerMessage, serverPermission, settingsRevisionKey } from '../src/settings'
import type { ServerConfig } from '../src/server'
import type { SaveResult } from '../src/settings'

const servers = [
  parseServer('https://dynacat.test')!,
  parseServer('https://dynacat.test/subpath')!,
  parseServer('http://other.test:8080')!,
] as const
const [first, , other] = servers

function mockBrowser(previous?: ServerConfig, revision?: unknown, origin = 'chrome-extension://dynacat-test', previousPattern = previous?.permissionPattern) {
  const stored: Record<string, unknown> = previous ? { [storageKey]: previous.baseURL } : {}
  if (revision !== undefined) stored[settingsRevisionKey] = revision
  const grants = new Set(previousPattern ? [previousPattern] : [])
  const removals: Array<{ removed: string, configured: string | undefined }> = []
  let queue = Promise.resolve()

  const permissions = {
    request: vi.fn(async ({ origins }: { origins: string[] }) => {
      for (const origin of origins) grants.add(origin)
      return true
    }),
    contains: vi.fn(async ({ origins }: { origins: string[] }) => origins.every(origin => grants.has(origin))),
    remove: vi.fn(async ({ origins }: { origins: string[] }) => {
      for (const origin of origins) {
        removals.push({ removed: origin, configured: parseServer(stored[storageKey])?.permissionPattern })
        grants.delete(origin)
      }
      return true
    }),
  }
  const local = {
    get: vi.fn(async () => ({ ...stored })),
    set: vi.fn(async (changes: Record<string, unknown>) => {
      Object.assign(stored, changes)
    }),
  }
  const runtime = {
    getURL: (path: string) => `${origin}/${path}`,
    onMessage: { addListener: vi.fn<typeof chrome.runtime.onMessage.addListener>() },
  }
  vi.stubGlobal('chrome', { permissions, storage: { local }, runtime })
  vi.stubGlobal('navigator', {
    locks: {
      request(name: string, save: () => Promise<SaveResult>) {
        expect(name).toBe(storageKey)
        const result = queue.then(save)
        queue = result.then(() => {}, () => {})
        return result
      },
    },
  })

  return { stored, grants, removals, permissions, local, runtime }
}

afterEach(() => vi.unstubAllGlobals())

const revisions = [undefined, false, true, 'legacy']
const saves = [undefined, ...servers].flatMap(previous =>
  servers.flatMap(next => revisions.map(revision => ({ previous, next, revision }))))

it.each(saves)('publishes every save of $next.baseURL for $revision', async ({ previous, next, revision }) => {
  const { stored, permissions, local } = mockBrowser(previous, revision)

  await expect(saveServer(next)).resolves.toBe('saved')
  expect(permissions.request).toHaveBeenCalledExactlyOnceWith(serverPermission(next))
  expect(stored[storageKey]).toBe(next.baseURL)
  expect(typeof stored[settingsRevisionKey]).toBe('boolean')
  expect(stored[settingsRevisionKey]).not.toBe(revision)
  expect(local.set).toHaveBeenCalledTimes(1)
  expect(permissions.contains).toHaveBeenCalledExactlyOnceWith(serverPermission(next))

  if (previous && previous.permissionPattern !== next.permissionPattern) {
    expect(permissions.remove).toHaveBeenCalledExactlyOnceWith(serverPermission(previous))
  }
  else {
    expect(permissions.remove).not.toHaveBeenCalled()
  }
})

it.each(['denied', 'revoked'] as const)('keeps the address when access is %s', async (result) => {
  const { stored, permissions, local } = mockBrowser(first, true)
  if (result === 'denied') permissions.request.mockResolvedValueOnce(false)
  else permissions.contains.mockResolvedValueOnce(false)

  await expect(saveServer(other)).resolves.toBe(result)
  expect(stored).toEqual({ [storageKey]: first.baseURL, [settingsRevisionKey]: true })
  expect(local.set).not.toHaveBeenCalled()
  expect(permissions.remove).not.toHaveBeenCalled()
})

it('keeps the previous address and grant when the storage write fails', async () => {
  const { stored, grants, permissions, local } = mockBrowser(first, true)
  local.set.mockRejectedValueOnce(new Error('storage unavailable'))

  await expect(saveServer(other)).rejects.toThrow('storage unavailable')
  expect(stored[storageKey]).toBe(first.baseURL)
  expect(grants.has(first.permissionPattern)).toBe(true)
  expect(permissions.remove).not.toHaveBeenCalled()
})

it('reports a cleanup failure after publishing the new address', async () => {
  const { stored, permissions } = mockBrowser(first)
  permissions.remove.mockRejectedValueOnce(new Error('permissions unavailable'))

  await expect(saveServer(other)).resolves.toBe('cleanup-failed')
  expect(stored[storageKey]).toBe(other.baseURL)
  expect(stored[settingsRevisionKey]).toBe(true)
})

it.each(['saved', 'denied'] as const)('finishes the background save as %s after the popup submits', async (result) => {
  vi.resetModules()
  const { stored, grants, permissions, runtime } = mockBrowser(first)
  let resolvePermission!: (granted: boolean) => void
  permissions.request.mockReturnValueOnce(new Promise((resolve) => {
    resolvePermission = resolve
  }))
  await import('../src/settings-worker')

  const receive = runtime.onMessage.addListener.mock.calls[0]![0]
  const message = { type: saveServerMessage, address: other.baseURL }
  expect(receive(message, { url: runtime.getURL('index.html') }, vi.fn())).toBeUndefined()
  expect(permissions.request).not.toHaveBeenCalled()

  const reply = vi.fn()
  expect(receive(message, { url: runtime.getURL('popup.html') }, reply)).toBe(true)
  expect(permissions.request).toHaveBeenCalledExactlyOnceWith(serverPermission(other))
  expect(stored[storageKey]).toBe(first.baseURL)

  if (result === 'saved') grants.add(other.permissionPattern)
  resolvePermission(result === 'saved')
  await vi.waitFor(() => expect(reply).toHaveBeenCalledExactlyOnceWith(result))
  expect(stored[storageKey]).toBe(result === 'saved' ? other.baseURL : first.baseURL)
})

const concurrentSaves = servers.flatMap(previous =>
  servers.flatMap(left => servers.map(right => ({ previous, left, right }))))

it.each(concurrentSaves)('keeps access to the committed address across simultaneous saves', async ({ previous, left, right }) => {
  const { stored, grants, removals, local } = mockBrowser(previous)

  const results = await Promise.all([saveServer(left), saveServer(right)])
  const committed = results[1] === 'saved' ? right : left
  expect(results[0]).toBe('saved')
  expect(['saved', 'revoked']).toContain(results[1])
  expect(stored[storageKey]).toBe(committed.baseURL)
  expect(grants.has(committed.permissionPattern)).toBe(true)
  expect(local.set).toHaveBeenCalledTimes(results.filter(result => result === 'saved').length)
  for (const { removed, configured } of removals) expect(removed).not.toBe(configured)
})

const firefoxOrigin = 'moz-extension://26c2bfb8-d127-41b0-9459-ab47a2a08974'
const firefoxSites = ['http://dash.test', 'https://dash.test', 'http://192.0.2.1', 'https://[::1]', 'http://xn--fsqu00a.test']
const firefoxAddresses = firefoxSites.flatMap(site =>
  ['', ':8080', ':8443'].map(port => ({ site, address: `${site}${port}/home/dash` })))

it.each(firefoxAddresses)('Firefox saves $address with a grant that applies on that host', async ({ site, address }) => {
  const { stored, grants } = mockBrowser(undefined, undefined, firefoxOrigin)

  await expect(saveServer(parseServer(address)!)).resolves.toBe('saved')
  expect(stored[storageKey]).toBe(address)
  expect([...grants]).toEqual([`${site}/*`])
})

it.each(firefoxSites)('Firefox keeps the shared grant when changing ports on %s', async (site) => {
  const previous = parseServer(`${site}:8080/dashboard`)!
  const next = parseServer(`${site}:8443/apps`)!
  const { stored, grants } = mockBrowser(previous, true, firefoxOrigin, `${site}/*`)

  await expect(saveServer(next)).resolves.toBe('saved')
  expect(stored).toEqual({ [storageKey]: next.baseURL, [settingsRevisionKey]: false })
  expect([...grants]).toEqual([`${site}/*`])
})

it.each(firefoxSites)('Firefox revokes the old host after publishing the new host from %s', async (site) => {
  const previous = parseServer(`${site}:8080/dash`)!
  const { stored, grants, permissions } = mockBrowser(previous, false, firefoxOrigin, `${site}/*`)
  const remove = permissions.remove.getMockImplementation()!
  permissions.remove.mockImplementation((permission) => {
    expect(stored[storageKey]).toBe(other.baseURL)
    return remove(permission)
  })

  await expect(saveServer(other)).resolves.toBe('saved')
  expect([...grants]).toEqual(['http://other.test/*'])
})

it.each(['chrome-extension://dynacat-test', firefoxOrigin])('saves after earlier access has already been revoked on %s', async (origin) => {
  const { stored, grants, permissions } = mockBrowser(first, true, origin)
  grants.clear()
  permissions.remove.mockResolvedValueOnce(false)

  await expect(saveServer(other)).resolves.toBe('saved')
  expect(stored).toEqual({ [storageKey]: other.baseURL, [settingsRevisionKey]: false })
  expect([...grants]).toEqual([origin === firefoxOrigin ? 'http://other.test/*' : 'http://other.test:8080/*'])
})

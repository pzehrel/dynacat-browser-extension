import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServerClient, pageURL, parseServer } from '../src/server'

afterEach(() => vi.unstubAllGlobals())

describe('server settings', () => {
  it('grants the selected scheme, hostname and port while preserving the path prefix', () => {
    for (const [scheme, defaultPort] of [['http', '80'], ['https', '443']] as const) {
      for (const host of ['dashboard.test', '192.0.2.3', '[::1]', 'xn--fsqu00a.test']) {
        for (const port of ['', ':8443']) {
          for (const path of ['', '/dynacat', '/home/dash/']) {
            const config = parseServer(` ${scheme}://${host}${port}${path} `)!
            expect(config.baseURL).toBe(`${scheme}://${host}${port}${path.replace(/\/$/, '')}`)
            expect(config.permissionPattern).toBe(`${scheme}://${host}:${port.slice(1) || defaultPort}/*`)
            expect(pageURL(config, '新闻').href).toBe(`${config.baseURL}/%E6%96%B0%E9%97%BB`)
          }
        }
      }
    }
  })

  it('rejects literal and encoded wildcards before asking Chrome for access', () => {
    for (const encoded of ['*', '＊', '%2a', '%2A', '%252a', '%252A', '%EF%BC%8A']) {
      for (const hostname of [encoded, `${encoded}.example.test`, `app${encoded}.example.test`]) {
        for (const scheme of ['http', 'https']) {
          expect(parseServer(`${scheme}://${hostname}:8443/dash`)).toBeNull()
        }
      }
    }
    expect(parseServer('https://例子.test')?.permissionPattern).toBe('https://xn--fsqu00a.test:443/*')
  })

  it.each([
    'https://*',
    'https://*.example.com',
    'file:///tmp/dash',
    'chrome://newtab',
    'home.example',
    'http://u:p@home.example',
    'http://@home.example',
    'http:////home.example',
    'http://home.example/?query',
    'http://home.example/#hash',
    'http://home.example/a%2fb',
    'http://home.example/a%5cb',
    'http://home.example/a//b',
  ])('rejects %s', (url) => {
    expect(parseServer(url)).toBeNull()
  })
})

describe('dashboard requests', () => {
  const server = parseServer('http://server.test:8080/dash')!

  it('uses credentials for the original endpoints and disables automatic redirects', async () => {
    const fetch = vi.fn().mockImplementation(() => new Response('ok'))
    vi.stubGlobal('fetch', fetch)
    const client = createServerClient(server)
    await client.document(null)
    await client.api('pages/home/content/')
    await client.api('widgets/44/content/')
    await client.api('sse/updates')

    expect(fetch.mock.calls.map(([url]) => url.href)).toEqual([
      'http://server.test:8080/dash/',
      'http://server.test:8080/dash/api/pages/home/content/',
      'http://server.test:8080/dash/api/widgets/44/content/',
      'http://server.test:8080/dash/api/sse/updates',
    ])
    for (const [, options] of fetch.mock.calls) {
      expect(options).toMatchObject({ redirect: 'manual', credentials: 'include' })
      expect(options.headers).toBeUndefined()
    }
  })

  it('rejects requests escaping the chosen origin or API prefix', () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const client = createServerClient(server)
    for (const path of [
      '../logout',
      '%2e%2e/logout',
      '/dash/apiary',
      '//server.test:8081/dash/api/sse/updates',
      'https://server.test:8080/dash/api/sse/updates',
      '//elsewhere.test/dash/api/sse/updates',
      'http://user@server.test:8080/dash/api/sse/updates',
    ]) {
      expect(() => client.api(path)).toThrowError()
    }
    expect(fetch).not.toHaveBeenCalled()
  })

  it('surfaces distinct authentication, connection and HTTP failures', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.redirect('https://other.test/login'))
      .mockResolvedValueOnce(Response.redirect('https://other.test/widget'))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockRejectedValueOnce(new TypeError('failed to fetch'))
    vi.stubGlobal('fetch', fetch)
    const client = createServerClient(server)
    await expect(client.document(null)).rejects.toMatchObject({ kind: 'auth' })
    await expect(client.api('widgets/4/content/')).rejects.toMatchObject({ kind: 'redirect' })
    await expect(client.api('pages/home/content/')).rejects.toMatchObject({ kind: 'auth', status: 401 })
    await expect(client.api('pages/home/content/')).rejects.toMatchObject({ kind: 'response', status: 502 })
    await expect(client.api('pages/home/content/')).rejects.toMatchObject({ kind: 'network' })
    expect(fetch).toHaveBeenCalledTimes(5)
  })
})

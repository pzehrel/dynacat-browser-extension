import { describe, expect, it } from 'vitest'
import { pageURL, parseServer } from '../src/server'

describe('server settings', () => {
  it('grants the selected scheme, hostname and port while preserving the path prefix', () => {
    for (const [scheme, defaultPort] of [['http', '80'], ['https', '443']] as const) {
      for (const host of ['dashboard.test', '192.0.2.3', '[::1]', 'xn--fsqu00a.test']) {
        for (const port of ['', ':8443']) {
          for (const path of ['', '/dynacat', '/home/dash/']) {
            const config = parseServer(` ${scheme}://${host}${port}${path} `)!
            expect(config.baseURL).toBe(`${scheme}://${host}${port}${path.replace(/\/$/, '')}`)
            expect(config.permissionPattern).toBe(`${scheme}://${host}:${port.slice(1) || defaultPort}/*`)
            expect(pageURL(config).href).toBe(`${config.baseURL}/`)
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

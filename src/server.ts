export interface ServerConfig {
  readonly baseURL: string
  readonly permissionPattern: string
}

export function parseServer(value: unknown): ServerConfig | null {
  if (typeof value !== 'string') return null
  const address = value.trim()
  const authority = /^https?:\/\/([^/]+)/i.exec(address)?.[1]
  if (!authority || /[*%@]/.test(authority) || /[\s\p{Cc}\p{Cs}\\?#]/u.test(address)) return null

  try {
    const url = new URL(address)
    if (/[*%]/.test(url.hostname)) return null
    if (/\/{2}|%(?:2f|5c|0[\da-f]|1[\da-f]|7f)/i.test(url.pathname)) return null

    return {
      baseURL: url.href.replace(/\/$/, ''),
      permissionPattern: `${url.protocol}//${url.hostname}:${url.port || (url.protocol === 'https:' ? '443' : '80')}/*`,
    }
  }
  catch {
    return null
  }
}

export function isPageSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
    && value !== '.' && value !== '..' && !/[\\/\p{Cc}\p{Cs}]/u.test(value)
}

export function asWidgetId(value: unknown): string | null {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) return null
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const id = String(value)
  return /^(0|[1-9][0-9]{0,19})$/.test(id) && BigInt(id) <= 18446744073709551615n ? id : null
}

export const storageKey = 'serverBaseURL'

export type RequestFailure = 'auth' | 'network' | 'response' | 'invalid-dashboard' | 'redirect' | 'write-rejected'

export class ServerError extends Error {
  constructor(readonly kind: RequestFailure, readonly status?: number) {
    super(status === undefined ? kind : `${kind} (${status})`)
  }
}

export function pageURL(server: ServerConfig, slug: string | null): URL {
  return new URL(`${server.baseURL}/${isPageSlug(slug) ? encodeURIComponent(slug) : ''}`)
}

export function pageSlugFromURL(server: ServerConfig, href: string): string | null {
  const url = new URL(href)
  const prefix = new URL(`${server.baseURL}/`)
  if (url.origin !== prefix.origin || !url.pathname.startsWith(prefix.pathname) || url.search || url.hash) {
    return null
  }

  try {
    const slug = decodeURIComponent(url.pathname.slice(prefix.pathname.length))
    return isPageSlug(slug) ? slug : null
  }
  catch {
    return null
  }
}

export function createServerClient(server: ServerConfig) {
  const apiRoot = new URL(`${server.baseURL}/api/`)

  async function request(url: URL, init: RequestInit, documentRequest = false): Promise<Response> {
    let response
    try {
      response = await fetch(url, {
        ...init,
        credentials: 'include',
        redirect: 'manual',
        referrerPolicy: 'no-referrer',
        signal: init.signal ?? AbortSignal.timeout(20000),
      })
    }
    catch {
      throw new ServerError('network')
    }

    if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
      throw new ServerError(documentRequest ? 'auth' : 'redirect')
    }
    if (response.status === 403 && init.method === 'POST') {
      throw new ServerError('write-rejected', response.status)
    }
    if (response.status === 401 || response.status === 403) throw new ServerError('auth', response.status)
    if (!response.ok) throw new ServerError('response', response.status)
    return response
  }

  return {
    async document(slug: string | null) {
      const url = pageURL(server, slug)
      const response = await request(url, {}, true)
      return { url, html: await response.text() }
    },
    api(path: string, init: RequestInit = {}) {
      const url = new URL(path, apiRoot)
      if (url.origin !== apiRoot.origin || !url.pathname.startsWith(apiRoot.pathname) || url.username || url.password) {
        throw new ServerError('response')
      }
      return request(url, init)
    },
  }
}

export type ServerClient = ReturnType<typeof createServerClient>

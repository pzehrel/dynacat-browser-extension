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

export const storageKey = 'serverBaseURL'

export function pageURL(server: ServerConfig): URL {
  return new URL(`${server.baseURL}/`)
}

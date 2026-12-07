import { asWidgetId, ServerError } from './server'
import type { ServerClient } from './server'

interface WidgetUpdate {
  widgetId: string
  html: string
}

function widgetUpdate(data: string): WidgetUpdate | null {
  try {
    const payload = JSON.parse(data)
    const widgetId = asWidgetId(payload?.widgetId)
    return widgetId !== null && typeof payload?.html === 'string' ? { widgetId, html: payload.html } : null
  }
  catch {
    return null
  }
}

export async function readWidgetUpdates(stream: ReadableStream<Uint8Array<ArrayBuffer>>, onUpdate: (update: WidgetUpdate) => void) {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader()
  let line = ''
  let event = ''
  let data: string[] = []
  let skipLF = false

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      let start = 0

      for (const match of value.matchAll(/[\r\n]/g)) {
        const index = match.index
        line += value.slice(start, index)
        start = index + 1

        if (!(skipLF && match[0] === '\n' && line.length === 0)) {
          if (line === '') {
            if (event === 'widget-update') {
              const update = widgetUpdate(data.join('\n'))
              if (update) onUpdate(update)
            }
            event = ''
            data = []
          }
          else {
            const colon = line.indexOf(':')
            const field = colon === -1 ? line : line.slice(0, colon)
            const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')
            if (field === 'event') event = value
            if (field === 'data') data.push(value)
          }
        }
        skipLF = match[0] === '\r'
        line = ''
      }
      line += value.slice(start)
    }
  }
  finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

export function subscribeToWidgets(
  client: ServerClient,
  onUpdate: (widgetId: string, html: string) => void,
  onFailure: (error: unknown) => void,
  onConnected: () => void,
) {
  const abort = new AbortController()
  let retry: ReturnType<typeof setTimeout> | undefined
  let retryDelay = 3000

  async function connect() {
    try {
      const response = await client.api('sse/updates', {
        headers: { Accept: 'text/event-stream' },
        signal: abort.signal,
      })
      if (response.status === 204) return
      const type = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase()
      if (!response.body || type !== 'text/event-stream') {
        throw new ServerError('response', response.status)
      }

      retryDelay = 3000
      onConnected()
      await readWidgetUpdates(response.body, ({ widgetId, html }) => {
        if (abort.signal.aborted) return
        onUpdate(widgetId, html)
      })
    }
    catch (error) {
      if (abort.signal.aborted) return
      onFailure(error)
      if (error instanceof ServerError && error.kind === 'auth') return
    }
    if (!abort.signal.aborted) {
      retry = setTimeout(() => {
        void connect()
      }, retryDelay)
      retryDelay = Math.min(retryDelay * 2, 30000)
    }
  }

  void connect()

  return () => {
    abort.abort()
    clearTimeout(retry)
  }
}

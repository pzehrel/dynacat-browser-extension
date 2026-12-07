import { expect, it } from 'vitest'
import { readWidgetUpdates } from '../src/updates'

it.each([1, 2, 3, 5, 8, 13, 21, 1024])('dispatches complete valid widget events when streamed in %i byte chunks', async (chunkSize) => {
  const messages = new TextEncoder().encode([
    ': connected\r\n\r\n',
    'event: widget-update\r\ndata: {"widgetId": 22,\r\ndata: "html": "<p>动态</p>"}\r\n\r\n',
    'event: widget-update\rdata: {"widgetId": "22\\"bad", "html":"discard"}\r\r',
    'event: widget-update\ndata: {"widgetId":22,"html":22}\n\n',
    'event: widget-update\ndata: {"widgetId":1e25,"html":"discard"}\n\n',
    'event: other\ndata: {"widgetId":22,"html":"discard"}\n\n',
    'event: widget-update\ndata: {"widgetId":"18446744073709551615","html":"updated"}\n\n',
    'event: widget-update\ndata: {"widgetId":22,"html":"incomplete"}',
  ].join(''))
  const received: unknown[] = []
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      for (let offset = 0; offset < messages.length; offset += chunkSize) {
        controller.enqueue(messages.slice(offset, offset + chunkSize))
      }
      controller.close()
    },
  })

  await readWidgetUpdates(stream, update => received.push(update))
  expect(received).toEqual([
    { widgetId: '22', html: '<p>动态</p>' },
    { widgetId: '18446744073709551615', html: 'updated' },
  ])
})

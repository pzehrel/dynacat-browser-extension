import { expect, it } from 'vitest'
import { createSettingsReload } from '../src/settings'

const events = ['current', 'home'] as const
const sequences = [
  [],
  ...events.map(event => [event]),
  ...events.flatMap(first => events.map(second => [first, second])),
  ...events.flatMap(first => events.flatMap(second => events.map(third => [first, second, third]))),
]

it.each(sequences.map(sequence => ({ sequence })))('reconciles reload requests after the save dialog closes: $sequence', ({ sequence }) => {
  const navigated: string[] = []
  const reload = createSettingsReload(target => navigated.push(target))

  expect(reload.begin()).toBe(true)
  expect(reload.begin()).toBe(false)
  for (const event of sequence) reload.request(event)
  expect(navigated).toEqual([])

  reload.finish()
  expect(navigated).toEqual(sequence.includes('home') ? ['home'] : sequence.length ? ['current'] : [])
})

it('navigates immediately when the window is idle and coalesces follow-up notifications', () => {
  const navigated: string[] = []
  const reload = createSettingsReload(target => navigated.push(target))

  reload.request('home')
  reload.request('current')
  expect(navigated).toEqual(['home'])
})

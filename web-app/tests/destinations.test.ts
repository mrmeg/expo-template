import { expect, test } from 'bun:test'

import { destinationFor } from '../src/app/destinations'

test('each destination owns its own URL and what is under it', () => {
  expect(destinationFor('/media').to).toBe('/media')
  expect(destinationFor('/profile').to).toBe('/profile')
  expect(destinationFor('/settings').to).toBe('/settings')
})

test('the gallery and the demos are under Explore', () => {
  expect(destinationFor('/').to).toBe('/')
  expect(destinationFor('/components/Button').to).toBe('/')
  expect(destinationFor('/tasks').to).toBe('/')
})

test('a URL that only starts like a destination is not under it', () => {
  expect(destinationFor('/mediator').to).toBe('/')
})

test('the billing return page is under Profile, where checkout started', () => {
  expect(destinationFor('/billing/return').to).toBe('/profile')
})

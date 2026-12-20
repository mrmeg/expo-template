import { expect, test } from 'bun:test'
import { pathOfLink } from '../src/shims/expo-router/links'

test('the app scheme: everything after it is the path', () => {
  expect(pathOfLink('templatenitro://components/Dialog')).toBe('/components/Dialog')
  expect(pathOfLink('templatenitro:///components/Dialog')).toBe('/components/Dialog')
  expect(pathOfLink('templatenitro://tasks?filter=open&page=2')).toBe('/tasks?filter=open&page=2')
  expect(pathOfLink('TemplateNitro://looks/glass')).toBe('/looks/glass')
})

test('a link with no path opens the home route', () => {
  expect(pathOfLink('templatenitro://')).toBe('/')
  expect(pathOfLink('templatenitro:///')).toBe('/')
})

test('a web link gives its path and query without the host', () => {
  expect(pathOfLink('https://example.com/components/Dialog?tab=2')).toBe('/components/Dialog?tab=2')
  expect(pathOfLink('https://example.com')).toBe('/')
  expect(pathOfLink('http://example.com?tab=2')).toBe('/?tab=2')
})

test('a fragment is dropped', () => {
  expect(pathOfLink('templatenitro://components/Dialog#usage')).toBe('/components/Dialog')
})

test('text that is not a link gives nothing', () => {
  expect(pathOfLink('components/Dialog')).toBeUndefined()
  expect(pathOfLink('mailto:someone@example.com')).toBeUndefined()
  expect(pathOfLink('')).toBeUndefined()
})

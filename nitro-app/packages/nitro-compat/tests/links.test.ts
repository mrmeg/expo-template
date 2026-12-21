import { expect, test } from 'bun:test'
import { linkState, pathOfLink } from '../src/shims/expo-router/links'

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

test('a launch link to a stack screen starts with that screen above the root', () => {
  expect(linkState({ name: 'units/[id]', params: { id: '7' } }, '(tabs)')).toEqual({
    index: 1,
    routes: [{ name: '(tabs)' }, { name: 'units/[id]', params: { id: '7' } }],
  })
})

test('a launch link to a tab starts with the tab navigator showing it', () => {
  expect(linkState({ name: 'explore', tabOf: '(tabs)', params: { q: 'x' } }, '(tabs)')).toEqual({
    routes: [{ name: '(tabs)', state: { routes: [{ name: 'explore', params: { q: 'x' } }] } }],
  })
})

test('a launch link to the root screen starts with only the root', () => {
  expect(linkState({ name: '(tabs)', params: {} }, '(tabs)')).toEqual({ routes: [{ name: '(tabs)', params: {} }] })
})

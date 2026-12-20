/**
 * Unit tests for Overview search, gallery filtering/packing, look swatch
 * strips, component detail grouping, and playground JSX code printing.
 */
import { describe, expect, test } from 'bun:test'

import {
  ALL_CATEGORIES,
  COMPONENT_CATEGORIES,
  EXPLORE_RAIL_IDS,
  blocksUsingComponent,
  componentsInGalleryOrder,
  countByCategory,
  filterComponents,
  groupComponentsByCategory,
  neighbours,
  packGalleryRows,
  pickComponents,
  pickSpotlightBlock,
  searchRegistries,
  toWebRoute,
} from '@/client/logic/showcase/filters'
import { choice, initialValues, jsx, number, raw, text, toggle } from '@/client/logic/showcase/playground'
import { lookStrip } from '@/client/showcase/lookReference'
import { DEMO_LOOKS } from '@/client/showcase/looks'
import { COMPONENTS } from '@/client/showcase/registry'

import { matchComponents, parseCategoryParam, validateComponentsSearch } from '../src/features/gallery/ComponentsPage'
import { groupVariants, importSnippet } from '../src/features/gallery/details'

describe('Explore search and registries', () => {
  test('blank query returns no hits', () => {
    expect(searchRegistries('')).toEqual([])
    expect(searchRegistries('   ')).toEqual([])
  })

  test('searches across components, blocks, templates, looks, and tools in order', () => {
    const search = (q: string) => searchRegistries(q, { looks: DEMO_LOOKS, normalizeRoute: toWebRoute })
    const heroHits = search('hero')
    expect(heroHits.some(h => h.kind === 'block' && h.id === 'hero')).toBe(true)
    expect(heroHits.some(h => h.kind === 'template' && h.id === 'hero')).toBe(true)

    const buttonHits = search('button')
    expect(buttonHits[0]).toMatchObject({ kind: 'component', id: 'Button', route: '/components/Button' })
    expect(buttonHits.some(h => h.kind === 'block' && h.id === 'hero')).toBe(true)

    const meridianHits = search('meridian')
    expect(meridianHits).toEqual([
      expect.objectContaining({ kind: 'look', id: 'meridian', route: '/looks/meridian' }),
    ])

    const surfaceHits = search('surface lab')
    expect(surfaceHits).toEqual([
      expect.objectContaining({ kind: 'tool', id: 'surface-lab', route: '/looks/surface-lab' }),
    ])
  })

  test('strips Expo route groups into clean web routes', () => {
    expect(toWebRoute('/(main)/(tabs)')).toBe('/')
    expect(toWebRoute('/(main)/(demos)/screen-settings')).toBe('/screen-settings')
    expect(toWebRoute('/(main)/(demos)/tasks')).toBe('/tasks')
  })

  test('Explore rail picks all 8 components in editorial order and spotlights stat-row', () => {
    expect(pickComponents(EXPLORE_RAIL_IDS).map(c => c.id)).toEqual([...EXPLORE_RAIL_IDS])
    expect(pickSpotlightBlock()?.id).toBe('stat-row')
  })

  test('DEMO_LOOKS resolves 5 light and dark swatch strips', () => {
    expect(DEMO_LOOKS).toHaveLength(5)
    for (const demo of DEMO_LOOKS) {
      expect(lookStrip(demo.look, 'light')).toHaveLength(5)
      expect(lookStrip(demo.look, 'dark')).toHaveLength(5)
    }
  })
})

describe('Components gallery filtering and packing', () => {
  test('counts all 46 components across 7 categories', () => {
    const counts = countByCategory(COMPONENTS, COMPONENT_CATEGORIES)
    const sum = Object.values(counts).reduce((a, b) => a + b, 0)
    expect(sum).toBe(46)
    expect(groupComponentsByCategory(COMPONENTS)).toHaveLength(7)
    expect(filterComponents('form').length).toBe(counts.form)
    expect(filterComponents(ALL_CATEGORIES).length).toBe(46)
  })

  test('matchComponents searches name, category, and purpose text', () => {
    expect(matchComponents(COMPONENTS, 'Button').some(c => c.id === 'Button')).toBe(true)
    expect(matchComponents(COMPONENTS, 'verification code').some(c => c.id === 'InputOTP')).toBe(true)
    expect(matchComponents(COMPONENTS, '')).toHaveLength(46)
  })

  test('validateComponentsSearch accepts valid categories and drops invalid or all', () => {
    expect(parseCategoryParam('form')).toBe('form')
    expect(parseCategoryParam('all')).toBe('all')
    expect(parseCategoryParam('unknown')).toBeNull()
    expect(validateComponentsSearch({ category: 'overlay' })).toEqual({ category: 'overlay' })
    expect(validateComponentsSearch({ category: 'all' })).toEqual({})
    expect(validateComponentsSearch({ category: 'bogus' })).toEqual({})
  })

  test('packGalleryRows keeps rows full before placing wide entries', () => {
    const entries = ['A', 'WIDE', 'B', 'C']
    const rows = packGalleryRows(entries, 2, e => e === 'WIDE')
    expect(rows).toEqual([
      { wide: false, entries: ['A', 'B'] },
      { wide: true, entries: ['WIDE'] },
      { wide: false, entries: ['C'] },
    ])
  })

  test('neighbours and blocksUsingComponent match gallery order', () => {
    const ordered = componentsInGalleryOrder()
    const first = ordered[0]
    expect(first?.id).toBe('Button')
    const adj = neighbours('Button', ordered)
    expect(adj.previous).toBeUndefined()
    expect(adj.next?.id).toBe('Checkbox')
    expect(blocksUsingComponent('Button').length).toBeGreaterThan(0)
  })
})

describe('Component detail helpers and playground JSX printer', () => {
  test('importSnippet formats package import path', () => {
    expect(importSnippet('Button', '@mrmeg/expo-ui/components/Button')).toBe(
      'import { Button } from "@mrmeg/expo-ui/components/Button";',
    )
  })

  test('groupVariants orders ungrouped first, named middle, and Checks last', () => {
    const noop = () => null as never
    const grouped = groupVariants([
      { label: 'check', group: 'Checks', render: noop },
      { label: 'preset', group: 'Presets', render: noop },
      { label: 'plain', render: noop },
    ])
    expect(grouped.map(g => g.group)).toEqual([null, 'Presets', 'Checks'])
  })

  test('playground initialValues and jsx omit default props and break long tags', () => {
    const controls = {
      preset: choice('Preset', ['default', 'outline']),
      size: choice('Size', ['sm', 'md'], 'md'),
      text: text('Text', 'Save'),
      loading: toggle('Loading'),
      length: number('Length', { min: 4, max: 8 }, 6),
    }
    expect(initialValues(controls)).toEqual({
      preset: 'default',
      size: 'md',
      text: 'Save',
      loading: false,
      length: 6,
    })

    expect(
      jsx('Button', { preset: 'default', text: 'Save', loading: false }, { defaults: { preset: 'default', loading: false } }),
    ).toBe('<Button text="Save" />')

    expect(
      jsx(
        'Button',
        { preset: 'outline', size: 'lg', text: 'Save changes', onPress: raw('handleSave') },
        { defaults: { preset: 'default', size: 'md' } },
      ),
    ).toBe('<Button\n  preset="outline"\n  size="lg"\n  text="Save changes"\n  onPress={handleSave}\n/>')
  })
})

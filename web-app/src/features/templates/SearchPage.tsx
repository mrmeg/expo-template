import { useMemo, useState } from 'react'

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  Select,
  SelectItem,
  Text,
  TextInput,
  ToggleGroup,
  ToggleGroupIcon,
  ToggleGroupItem,
} from '@mrmeg/web-ui'

import styles from './SearchPage.module.css'

interface SearchItem {
  id: string
  title: string
  description: string
  type: 'article' | 'product'
  tag: string
}

const ALL_ITEMS: SearchItem[] = [
  { id: '1', title: 'Getting Started with React Native', description: 'A beginner-friendly guide covering setup, components, and navigation.', type: 'article', tag: 'Guide' },
  { id: '2', title: 'Wireless Earbuds Pro', description: 'Noise-cancelling earbuds with 8-hour battery life.', type: 'product', tag: '$129.99' },
  { id: '3', title: 'State Management Patterns', description: 'Comparing Zustand, Redux, and Jotai for React Native apps.', type: 'article', tag: 'Tutorial' },
  { id: '4', title: 'Ergonomic Keyboard', description: 'Split mechanical keyboard with programmable keys.', type: 'product', tag: '$179.99' },
  { id: '5', title: 'Building Accessible Apps', description: 'Best practices for screen readers, color contrast, and touch targets.', type: 'article', tag: 'Guide' },
  { id: '6', title: 'USB-C Monitor Stand', description: 'Aluminum stand with built-in hub and 100W charging.', type: 'product', tag: '$89.99' },
  { id: '7', title: 'Expo Router Deep Dive', description: 'File-based routing, layouts, and typed routes explained.', type: 'article', tag: 'Tutorial' },
  { id: '8', title: 'Minimalist Desk Mat', description: 'Felt desk mat in charcoal gray, 900 x 400 mm.', type: 'product', tag: '$34.99' },
  { id: '9', title: 'Animation Performance Tips', description: 'How to keep animations smooth with React Native Animated.', type: 'article', tag: 'Guide' },
  { id: '10', title: 'Portable Charger 20K', description: 'Compact power bank with dual USB-C ports.', type: 'product', tag: '$49.99' },
]

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'article', label: 'Articles' },
  { key: 'product', label: 'Products' },
]

const SORT_OPTIONS = [
  { key: 'relevance', label: 'Relevance' },
  { key: 'title', label: 'Title, A to Z' },
]

const SUGGESTIONS = ['React Native', 'Keyboard', 'Charger']

export function SearchPage() {
  const [query, setQuery] = useState('')
  const [filterKey, setFilterKey] = useState('all')
  const [sort, setSort] = useState('relevance')
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')

  const sortedItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    const filtered = ALL_ITEMS.filter((item) => {
      const matchesQuery = !trimmed
        || item.title.toLowerCase().includes(trimmed)
        || item.description.toLowerCase().includes(trimmed)
      const matchesFilter = filterKey === 'all' || item.type === filterKey
      return matchesQuery && matchesFilter
    })
    return sort === 'title'
      ? [...filtered].sort((a, b) => a.title.localeCompare(b.title))
      : filtered
  }, [query, filterKey, sort])

  const countLabel = sortedItems.length === 1 ? 'result' : 'results'

  return (
    <div className={styles.screen} data-testid="search-screen">
      <div className={styles.searchContainer}>
        <TextInput
          placeholder="Search articles and products"
          aria-label="Search articles and products"
          leftIcon="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
      </div>

      <div className={styles.filtersContainer}>
        <ToggleGroup
          type="single"
          variant="chip"
          size="lg"
          value={filterKey}
          onValueChange={(next) => {
            if (next) setFilterKey(next)
          }}
          aria-label="Filters"
        >
          {FILTERS.map(filter => (
            <ToggleGroupItem key={filter.key} value={filter.key}>
              {filter.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className={styles.toolbar}>
        <Text as="span" size="sm" tone="dim" aria-live="polite">
          {sortedItems.length} {countLabel}
        </Text>

        <div className={styles.toolbarRight}>
          <Select
            value={sort}
            onValueChange={setSort}
            size="md"
            aria-label={`Sort by ${SORT_OPTIONS.find(o => o.key === sort)?.label ?? ''}`.trim()}
            className={styles.sortSelect}
          >
            {SORT_OPTIONS.map(option => (
              <SelectItem key={option.key} value={option.key} label={option.label} />
            ))}
          </Select>

          <ToggleGroup
            type="single"
            value={viewMode}
            onValueChange={(next) => {
              if (next === 'list' || next === 'grid') setViewMode(next)
            }}
            aria-label="Layout"
          >
            <ToggleGroupItem value="list" aria-label="List">
              <ToggleGroupIcon name="list" />
            </ToggleGroupItem>
            <ToggleGroupItem value="grid" aria-label="Grid">
              <ToggleGroupIcon name="layout-grid" />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      {sortedItems.length === 0 ? (
        <EmptyState
          icon="search"
          title="No results found"
          description="Try a different search term or adjust your filters."
          action={(
            <div className={styles.suggestions}>
              <Text size="sm" tone="dim">Try searching for</Text>
              <div className={styles.suggestionsRow}>
                {SUGGESTIONS.map(suggestion => (
                  <Button
                    key={suggestion}
                    preset="secondary"
                    size="md"
                    onClick={() => setQuery(suggestion)}
                  >
                    {suggestion}
                  </Button>
                ))}
              </div>
            </div>
          )}
        />
      ) : viewMode === 'grid' ? (
        <div className={styles.grid} data-testid="search-list">
          {sortedItems.map(item => (
            <Card key={item.id} className={styles.tile}>
              <Text as="span" size="base" weight="semibold">
                {item.title}
              </Text>
              <Badge variant={item.type === 'article' ? 'secondary' : 'outline'}>
                {item.tag}
              </Badge>
            </Card>
          ))}
        </div>
      ) : (
        <ItemGroup data-testid="search-list">
          {sortedItems.map(item => (
            <Item key={item.id}>
              <ItemMedia className={styles.rowIcon}>
                <Icon name={item.type === 'article' ? 'file-text' : 'package'} size={20} />
              </ItemMedia>
              <ItemContent>
                <ItemTitle className={styles.rowTitle}>{item.title}</ItemTitle>
                <ItemDescription className={styles.rowDescription}>{item.description}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge variant={item.type === 'article' ? 'secondary' : 'outline'}>
                  {item.tag}
                </Badge>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  )
}

/**
 * `FlatList` and `SectionList` backed by NitroUI's native recycling `List`
 * (`UICollectionView` on iOS, `RecyclerView` on Android) via `ListDataSource`.
 *
 * Falls back to `ScrollView` / `SnapScrollView` only for:
 *  - `inverted` lists (mirrored scale transforms + `BelowBars`)
 *  - paging / snapping carousels (`snaps(props)`)
 *  - explicit `scrollEnabled === false` embedded lists inside a parent scroll view
 */
import {
  Fragment,
  isValidElement,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import { Platform } from 'nitro-ui-core'
import {
  List,
  ListDataSource,
  useSafeAreaInsets as useScreenInsets,
  type ColorValue,
  type EdgeInsets,
  type ListItem,
  type ListRenderers,
  type RefreshControl as HostRefreshControl,
  type ScrollEvent,
} from 'nitro-ui-renderer'
import { useDirectStyle } from './direct'
import type { NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { releasePresses } from './press'
import {
  extractRefreshControl,
  ScrollView,
  type NativeScrollEvent,
  type ScrollViewHandle,
  type ScrollViewProps,
} from './ScrollView'
import { snaps } from './SnapScrollView'
import { flattenStyle, hostStyle } from './style'
import { noteUnsupported } from './unsupported'
import { View } from './View'

type Slot = ComponentType<unknown> | ReactElement | null | undefined

function renderSlot(slot: Slot): ReactNode {
  if (slot === null || slot === undefined) return null
  if (isValidElement(slot)) return slot
  const Component = slot as ComponentType<unknown>
  return <Component />
}

function hasSlot(slot: Slot): boolean {
  return slot !== null && slot !== undefined
}

export interface ViewToken<Item> {
  item: Item
  key: string
  index: number | null
  isViewable: boolean
}

export interface ViewabilityConfig {
  minimumViewTime?: number
  viewAreaCoveragePercentThreshold?: number
  itemVisiblePercentThreshold?: number
  waitForInteraction?: boolean
}

export interface FlatListHandle extends ScrollViewHandle {
  scrollToIndex(params: { index: number; animated?: boolean | null; viewOffset?: number; viewPosition?: number }): void
  scrollToOffset(params: { offset: number; animated?: boolean | null }): void
  scrollToItem(params: { item: unknown; animated?: boolean | null; viewOffset?: number; viewPosition?: number }): void
  recordInteraction(): void
  getNativeScrollRef(): ScrollViewHandle | null
}

export interface FlatListProps<Item> extends Omit<ScrollViewProps, 'children' | 'ref'> {
  data: readonly Item[] | null | undefined
  renderItem: (info: { item: Item; index: number; separators: Record<string, () => void> }) => ReactNode
  keyExtractor?: (item: Item, index: number) => string
  ItemSeparatorComponent?: ComponentType<unknown> | null
  ListHeaderComponent?: Slot
  ListFooterComponent?: Slot
  ListEmptyComponent?: Slot
  ListHeaderComponentStyle?: unknown
  ListFooterComponentStyle?: unknown
  /** Wraps each row; React Native hands it the row's `style`, `index` and `item`. */
  CellRendererComponent?: ComponentType<{ style?: unknown; index: number; item: Item; children?: ReactNode }> | null
  getItemLayout?: (data: readonly Item[] | null | undefined, index: number) => { length: number; offset: number; index: number }
  onViewableItemsChanged?: ((info: { viewableItems: ViewToken<Item>[]; changed: ViewToken<Item>[] }) => void) | null
  viewabilityConfig?: ViewabilityConfig
  /** Called once when the end comes within `onEndReachedThreshold` viewports, and again once the list has more items. */
  onEndReached?: ((info: { distanceFromEnd: number }) => void) | null
  /** How close the end must be, in viewport lengths, to call `onEndReached`. Defaults to 2, as in React Native. */
  onEndReachedThreshold?: number | null
  extraData?: unknown
  numColumns?: number
  columnWrapperStyle?: unknown
  inverted?: boolean | null
  estimatedItemSize?: number
  horizontal?: boolean | null
  scrollEnabled?: boolean
  style?: unknown
  contentContainerStyle?: unknown
  onScroll?: ScrollViewProps['onScroll']
  onLayout?: ScrollViewProps['onLayout']
  refreshControl?: ReactElement | null
  showsVerticalScrollIndicator?: boolean
  showsHorizontalScrollIndicator?: boolean
  ref?: Ref<FlatListHandle>
}

export interface SectionBase<Item> {
  data: readonly Item[]
  key?: string
  [field: string]: unknown
}

export interface SectionListHandle extends ScrollViewHandle {
  scrollToLocation(params: {
    sectionIndex: number
    itemIndex: number
    animated?: boolean | null
    viewOffset?: number
    viewPosition?: number
  }): void
  scrollToOffset(params: { offset: number; animated?: boolean | null }): void
  recordInteraction(): void
  getNativeScrollRef(): ScrollViewHandle | null
}

export interface SectionListProps<Item, Section extends SectionBase<Item>> extends Omit<ScrollViewProps, 'children' | 'ref'> {
  sections: readonly Section[]
  renderItem: (info: { item: Item; index: number; section: Section; separators: Record<string, () => void> }) => ReactNode
  renderSectionHeader?: (info: { section: Section }) => ReactNode
  renderSectionFooter?: (info: { section: Section }) => ReactNode
  keyExtractor?: (item: Item, index: number) => string
  ItemSeparatorComponent?: ComponentType<unknown> | null
  SectionSeparatorComponent?: ComponentType<unknown> | null
  ListHeaderComponent?: Slot
  ListFooterComponent?: Slot
  ListEmptyComponent?: Slot
  ListHeaderComponentStyle?: unknown
  ListFooterComponentStyle?: unknown
  stickySectionHeadersEnabled?: boolean
  extraData?: unknown
  estimatedItemSize?: number
  onViewableItemsChanged?: ((info: { viewableItems: ViewToken<Item>[]; changed: ViewToken<Item>[] }) => void) | null
  viewabilityConfig?: ViewabilityConfig
  horizontal?: boolean | null
  scrollEnabled?: boolean
  style?: unknown
  contentContainerStyle?: unknown
  onScroll?: ScrollViewProps['onScroll']
  onLayout?: ScrollViewProps['onLayout']
  refreshControl?: ReactElement | null
  showsVerticalScrollIndicator?: boolean
  showsHorizontalScrollIndicator?: boolean
  ref?: Ref<SectionListHandle>
}

const separators = { highlight() {}, unhighlight() {}, updateProps() {} }
const ZERO_INSET = { top: 0, left: 0, bottom: 0, right: 0 }
const DEFAULT_ESTIMATED_ITEM_SIZE = 44

/** React Native lays a horizontal list's cells out as rows, so a `flex: 1` row fills the cell's width. */
const HORIZONTAL_CELL = { flexDirection: 'row' as const }

/**
 * An inverted list, as React Native draws one: the scroll view is mirrored along its axis and so is
 * each cell, which puts the first row at the far end the right way up and makes a drag scroll with the finger.
 */
const MIRRORED_ROWS = { transform: [{ scaleY: -1 }] }
const MIRRORED_COLUMNS = { transform: [{ scaleX: -1 }] }

const FILLS = { flex: 1 }
const LIST_FRAME = { flexGrow: 1, flexShrink: 1, overflow: 'hidden' as const }

function keyOf<Item>(item: Item, index: number, keyExtractor: ((item: Item, index: number) => string) | undefined): string {
  if (keyExtractor !== undefined) return keyExtractor(item, index)
  const keyed = item as { key?: unknown; id?: unknown } | null
  if (keyed !== null && typeof keyed === 'object') {
    if (keyed.key !== undefined) return String(keyed.key)
    if (keyed.id !== undefined) return String(keyed.id)
  }
  return String(index)
}

function uniqueKey(seen: Set<string>, base: string): string {
  if (!seen.has(base)) {
    seen.add(base)
    return base
  }
  let suffix = 1
  while (seen.has(`${base}#${suffix}`)) suffix++
  const next = `${base}#${suffix}`
  seen.add(next)
  return next
}

function finiteNonNeg(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

export interface ListContentBox {
  contentPadding: EdgeInsets
  itemGap: number
  cellPaddingLeft: number
  cellPaddingRight: number
  maxWidth: number | undefined
  alignSelf: unknown
  flexGrowEmpty: boolean
  backgroundColor: unknown
}

/**
 * Translates React Native `contentContainerStyle` into NitroUI `List` `contentPadding`,
 * inter-item gap, and per-cell horizontal inset / centering rules.
 */
export function extractListContentBox(contentContainerStyle: unknown, horizontal: boolean): ListContentBox {
  const flat = flattenStyle(contentContainerStyle)
  if (flat === undefined) {
    return {
      contentPadding: { top: 0, right: 0, bottom: 0, left: 0 },
      itemGap: 0,
      cellPaddingLeft: 0,
      cellPaddingRight: 0,
      maxWidth: undefined,
      alignSelf: undefined,
      flexGrowEmpty: false,
      backgroundColor: undefined,
    }
  }
  const all = finiteNonNeg(flat.padding)
  const vert = flat.paddingVertical !== undefined ? finiteNonNeg(flat.paddingVertical) : all
  const horiz = flat.paddingHorizontal !== undefined ? finiteNonNeg(flat.paddingHorizontal) : all
  const top = flat.paddingTop !== undefined ? finiteNonNeg(flat.paddingTop) : vert
  const bottom = flat.paddingBottom !== undefined ? finiteNonNeg(flat.paddingBottom) : vert
  const left = flat.paddingLeft !== undefined ? finiteNonNeg(flat.paddingLeft) : flat.paddingStart !== undefined ? finiteNonNeg(flat.paddingStart) : horiz
  const right = flat.paddingRight !== undefined ? finiteNonNeg(flat.paddingRight) : flat.paddingEnd !== undefined ? finiteNonNeg(flat.paddingEnd) : horiz
  const axisGap = horizontal ? (flat.columnGap ?? flat.gap) : (flat.rowGap ?? flat.gap)
  const itemGap = finiteNonNeg(axisGap)
  const maxWidth = typeof flat.maxWidth === 'number' && Number.isFinite(flat.maxWidth) ? flat.maxWidth : undefined
  const flexGrowEmpty = (typeof flat.flexGrow === 'number' && flat.flexGrow > 0) || (typeof flat.flex === 'number' && flat.flex > 0)

  // On vertical lists, keep left/right padding on the cell wrapper so negative horizontal margins
  // (like full-bleed header bands) are not clipped by collection-view cell bounds and scrollbars
  // stay on the trailing edge of the viewport.
  return {
    contentPadding: horizontal
      ? { top: top, right: right, bottom: bottom, left: left }
      : { top: top, right: 0, bottom: bottom, left: 0 },
    itemGap: itemGap,
    cellPaddingLeft: horizontal ? 0 : left,
    cellPaddingRight: horizontal ? 0 : right,
    maxWidth: maxWidth,
    alignSelf: flat.alignSelf,
    flexGrowEmpty: flexGrowEmpty,
    backgroundColor: flat.backgroundColor,
  }
}

// ---------------------------------------------------------------------------
// Data-source builders (pure, exported for unit testing)
// ---------------------------------------------------------------------------

export interface FlatListItemTypes<Item> {
  header: { id: 'header' }
  row: { items: readonly Item[]; startIndex: number; isLast: boolean; extraData: unknown }
  empty: { id: 'empty' }
  footer: { id: 'footer' }
}

export interface BuiltFlatListData<Item> {
  entries: ListItem<FlatListItemTypes<Item>>[]
  /** Maps each original `data` index to the snapshot `(type, key)` that renders it. */
  indexToAnchor: Map<number, { type: 'row'; key: string }>
}

export function buildFlatListItems<Item>(params: {
  items: readonly Item[]
  numColumns?: number
  keyExtractor?: (item: Item, index: number) => string
  hasHeader: boolean
  hasFooter: boolean
  hasEmpty: boolean
  extraData?: unknown
}): BuiltFlatListData<Item> {
  const { items, keyExtractor, hasHeader, hasFooter, hasEmpty, extraData } = params
  const columns = params.numColumns !== undefined && params.numColumns > 1 ? Math.floor(params.numColumns) : 1
  const entries: ListItem<FlatListItemTypes<Item>>[] = []
  const indexToAnchor = new Map<number, { type: 'row'; key: string }>()

  if (hasHeader) {
    entries.push({ type: 'header', key: '__header__', data: { id: 'header' } })
  }

  if (items.length === 0) {
    if (hasEmpty) {
      entries.push({ type: 'empty', key: '__empty__', data: { id: 'empty' } })
    }
  } else {
    const seenRowKeys = new Set<string>()
    for (let start = 0; start < items.length; start += columns) {
      const slice = items.slice(start, start + columns)
      const baseKey = columns === 1
        ? keyOf(slice[0] as Item, start, keyExtractor)
        : slice.map((entry, offset) => keyOf(entry, start + offset, keyExtractor)).join('|')
      const rowKey = uniqueKey(seenRowKeys, baseKey)
      const isLast = start + columns >= items.length
      entries.push({
        type: 'row',
        key: rowKey,
        data: { items: slice, startIndex: start, isLast: isLast, extraData: extraData },
      })
      for (let offset = 0; offset < slice.length; offset++) {
        indexToAnchor.set(start + offset, { type: 'row', key: rowKey })
      }
    }
  }

  if (hasFooter) {
    entries.push({ type: 'footer', key: '__footer__', data: { id: 'footer' } })
  }

  return { entries: entries, indexToAnchor: indexToAnchor }
}

export interface SectionListItemTypes<Item, Section extends SectionBase<Item>> {
  header: { id: 'header' }
  sectionHeader: { section: Section; sectionIndex: number; extraData: unknown }
  item: {
    item: Item
    itemIndex: number
    section: Section
    sectionIndex: number
    isFirstInSection: boolean
    isLastInSection: boolean
    extraData: unknown
  }
  sectionFooter: { section: Section; sectionIndex: number; extraData: unknown }
  empty: { id: 'empty' }
  footer: { id: 'footer' }
}

export interface BuiltSectionListData<Item, Section extends SectionBase<Item>> {
  entries: ListItem<SectionListItemTypes<Item, Section>>[]
  /** Snapshot indices of each section header entry, ordered by section index. */
  sectionHeaderIndices: Array<{ sectionIndex: number; snapshotIndex: number; key: string }>
  /** Maps `"sectionIndex:itemIndex"` to its snapshot anchor. */
  locationToAnchor: Map<string, { type: 'sectionHeader' | 'item'; key: string }>
}

export function buildSectionListItems<Item, Section extends SectionBase<Item>>(params: {
  sections: readonly Section[]
  keyExtractor?: (item: Item, index: number) => string
  hasHeader: boolean
  hasFooter: boolean
  hasEmpty: boolean
  hasSectionHeader: boolean
  hasSectionFooter: boolean
  extraData?: unknown
}): BuiltSectionListData<Item, Section> {
  const { sections, keyExtractor, hasHeader, hasFooter, hasEmpty, hasSectionHeader, hasSectionFooter, extraData } = params
  const entries: ListItem<SectionListItemTypes<Item, Section>>[] = []
  const sectionHeaderIndices: Array<{ sectionIndex: number; snapshotIndex: number; key: string }> = []
  const locationToAnchor = new Map<string, { type: 'sectionHeader' | 'item'; key: string }>()

  if (hasHeader) {
    entries.push({ type: 'header', key: '__header__', data: { id: 'header' } })
  }

  if (sections.length === 0) {
    if (hasEmpty) {
      entries.push({ type: 'empty', key: '__empty__', data: { id: 'empty' } })
    }
  } else {
    const seenHeaderKeys = new Set<string>()
    const seenFooterKeys = new Set<string>()
    const seenItemKeys = new Set<string>()

    for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
      const section = sections[sectionIndex]!
      const sectionBase = section.key !== undefined ? String(section.key) : String(sectionIndex)

      if (hasSectionHeader) {
        const headerKey = uniqueKey(seenHeaderKeys, `sh-${sectionBase}`)
        sectionHeaderIndices.push({ sectionIndex: sectionIndex, snapshotIndex: entries.length, key: headerKey })
        entries.push({
          type: 'sectionHeader',
          key: headerKey,
          data: { section: section, sectionIndex: sectionIndex, extraData: extraData },
        })
        locationToAnchor.set(`${sectionIndex}:-1`, { type: 'sectionHeader', key: headerKey })
      }

      const data = section.data
      for (let itemIndex = 0; itemIndex < data.length; itemIndex++) {
        const item = data[itemIndex]!
        const itemBase = `${sectionBase}:${keyOf(item, itemIndex, keyExtractor)}`
        const itemKey = uniqueKey(seenItemKeys, itemBase)
        entries.push({
          type: 'item',
          key: itemKey,
          data: {
            item: item,
            itemIndex: itemIndex,
            section: section,
            sectionIndex: sectionIndex,
            isFirstInSection: itemIndex === 0,
            isLastInSection: itemIndex === data.length - 1,
            extraData: extraData,
          },
        })
        locationToAnchor.set(`${sectionIndex}:${itemIndex}`, { type: 'item', key: itemKey })
      }

      if (hasSectionFooter) {
        const footerKey = uniqueKey(seenFooterKeys, `sf-${sectionBase}`)
        entries.push({
          type: 'sectionFooter',
          key: footerKey,
          data: { section: section, sectionIndex: sectionIndex, extraData: extraData },
        })
      }
    }
  }

  if (hasFooter) {
    entries.push({ type: 'footer', key: '__footer__', data: { id: 'footer' } })
  }

  return {
    entries: entries,
    sectionHeaderIndices: sectionHeaderIndices,
    locationToAnchor: locationToAnchor,
  }
}

// ---------------------------------------------------------------------------
// onEndReached helpers (pure, exported for unit testing)
// ---------------------------------------------------------------------------

/** React Native's default `onEndReachedThreshold`, in viewport lengths. */
export const DEFAULT_END_REACHED_THRESHOLD = 2

/**
 * The length of a list's content along its scroll axis from what has been measured: measured
 * rows as they are, unmeasured rows at the measured average (or `estimate` before any row is
 * measured), the gaps between rows, and `fixed` (padding and the list header).
 */
export function estimateContentLength(params: {
  count: number
  measured: (index: number) => number | undefined
  estimate: number
  gap: number
  fixed: number
}): number {
  let sum = 0
  let seen = 0
  for (let index = 0; index < params.count; index++) {
    const length = params.measured(index)
    if (length === undefined) continue
    sum += length
    seen++
  }
  const unmeasured = seen > 0 ? sum / seen : params.estimate
  return params.fixed + sum + (params.count - seen) * unmeasured + Math.max(0, params.count - 1) * params.gap
}

export interface EndReachedState {
  /** The item count `onEndReached` was last called for, or -1 once the list has left the end zone. */
  sentForCount: number
}

/**
 * React Native's `onEndReached` rule: true when the end is within `threshold` viewports, once
 * per item count. Leaving that zone, or the list gaining items while still in it, allows the
 * next call.
 */
export function shouldCallOnEndReached(
  state: EndReachedState,
  params: { distanceFromEnd: number; viewport: number; threshold: number | null | undefined; itemCount: number },
): boolean {
  if (params.itemCount === 0 || params.viewport <= 0) return false
  const threshold = params.threshold ?? DEFAULT_END_REACHED_THRESHOLD
  if (params.distanceFromEnd > threshold * params.viewport) {
    state.sentForCount = -1
    return false
  }
  if (state.sentForCount === params.itemCount) return false
  state.sentForCount = params.itemCount
  return true
}

/**
 * The list's last row mounting: true once per item count, counted with `shouldCallOnEndReached`'s
 * calls, so the two never call `onEndReached` twice for the same items in a row.
 */
export function shouldCallOnLastRow(state: EndReachedState, itemCount: number): boolean {
  if (itemCount === 0 || state.sentForCount === itemCount) return false
  state.sentForCount = itemCount
  return true
}

/** Renders nothing. Mounts with a list's last row, and says so. */
function LastRowMounted(props: { onMount: () => void }): null {
  const onMount = props.onMount
  useLayoutEffect(onMount, [onMount])
  return null
}

// ---------------------------------------------------------------------------
// Viewability & sticky section header helpers (pure, exported for unit testing)
// ---------------------------------------------------------------------------

export function computeViewableIndices(params: {
  offset: number
  viewport: number
  count: number
  getItemExtent: (index: number) => { offset: number; length: number }
  thresholdPercent?: number
}): number[] {
  const { offset, viewport, count, getItemExtent, thresholdPercent = 0 } = params
  if (viewport <= 0 || count <= 0) return []
  const viewStart = offset
  const viewEnd = offset + viewport
  const visible: number[] = []
  for (let i = 0; i < count; i++) {
    const { offset: itemStart, length } = getItemExtent(i)
    const itemEnd = itemStart + length
    if (itemEnd <= viewStart) continue
    if (itemStart >= viewEnd) break
    const overlap = Math.min(itemEnd, viewEnd) - Math.max(itemStart, viewStart)
    if (overlap <= 0) continue
    if (thresholdPercent > 0 && length > 0) {
      if ((overlap / length) * 100 >= thresholdPercent) visible.push(i)
    } else {
      visible.push(i)
    }
  }
  return visible
}

export function diffViewableIndices<Item>(
  previous: readonly number[],
  next: readonly number[],
  makeToken: (index: number, isViewable: boolean) => ViewToken<Item> | undefined,
): { viewableItems: ViewToken<Item>[]; changed: ViewToken<Item>[] } | undefined {
  if (previous.length === next.length && previous.every((v, i) => v === next[i])) {
    return undefined
  }
  const prevSet = new Set(previous)
  const nextSet = new Set(next)
  const viewableItems: ViewToken<Item>[] = []
  const changed: ViewToken<Item>[] = []
  for (const index of next) {
    const token = makeToken(index, true)
    if (token === undefined) continue
    viewableItems.push(token)
    if (!prevSet.has(index)) changed.push(token)
  }
  for (const index of previous) {
    if (!nextSet.has(index)) {
      const token = makeToken(index, false)
      if (token !== undefined) changed.push(token)
    }
  }
  return { viewableItems: viewableItems, changed: changed }
}

export interface StickySectionLayout {
  sectionIndex: number
  y: number
  height: number
}

export function findActiveStickySection(
  scrollY: number,
  headers: readonly StickySectionLayout[],
): { sectionIndex: number; translateY: number } | undefined {
  if (headers.length === 0) return undefined
  let activeIndex = -1
  for (let i = 0; i < headers.length; i++) {
    if (headers[i]!.y <= scrollY) activeIndex = i
    else break
  }
  if (activeIndex < 0) return undefined
  const active = headers[activeIndex]!
  const next = headers[activeIndex + 1]
  let translateY = 0
  if (next !== undefined) {
    const push = next.y - scrollY - active.height
    if (push < 0) translateY = push
  }
  return { sectionIndex: active.sectionIndex, translateY: translateY }
}

function clampAlignment(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

function toHostRefreshControl(
  element: ReactElement | null | undefined,
  horizontal: boolean,
  latestOnRefresh: { current: () => void },
): HostRefreshControl | undefined {
  if (horizontal) return undefined
  const extracted = extractRefreshControl(element)
  if (extracted === undefined) return undefined
  latestOnRefresh.current = extracted.onRefresh
  return {
    refreshing: extracted.refreshing,
    onRefresh: () => latestOnRefresh.current(),
    ...(extracted.progressViewOffset !== undefined ? { progressViewOffset: extracted.progressViewOffset } : null),
    ...(extracted.tintColor !== undefined ? { tintColor: extracted.tintColor as ColorValue } : null),
  }
}

function listWrapperStyle(style: unknown, backgroundColor: unknown): unknown {
  const host = hostStyle(style)
  const needsFlex = host.layout.flex === undefined && host.layout.height === undefined
  const bg = backgroundColor !== undefined && host.style.background === undefined ? { backgroundColor: backgroundColor } : null
  return [needsFlex ? FILLS : null, bg, style]
}

// ---------------------------------------------------------------------------
// BelowBars (for inverted lists)
// ---------------------------------------------------------------------------

/**
 * Keeps an inverted list out from under the bars at the top of its screen.
 *
 * On iOS a screen's content runs under the navigation bar, and UIKit blurs what scrolls there. It
 * finds that edge in the scroll view's own coordinates, which a mirrored scroll view has upside
 * down, so the blur is switched off for an inverted list (`__noEdgeEffects`) and rows would pass
 * through the title in the clear. This frame takes the list's place in the layout, clips it, and
 * starts it below the bars. Where the list is already clear of them, as on Android, it adds nothing.
 */
function BelowBars({ style, children }: { style: unknown; children: ReactNode }) {
  const top = useScreenInsets().top
  const frame = useRef<NativeHandle | null>(null)
  const [under, setUnder] = useState(0)
  const measure = () => {
    frame.current?.measureInWindow((_x, y) => {
      const next = Math.max(0, Math.round(top - y))
      setUnder(now => (now === next ? now : next))
    })
  }
  useLayoutEffect(measure, [top])
  return (
    <View ref={frame} style={[LIST_FRAME, style]} onLayout={measure}>
      {under === 0 ? null : <View style={{ height: under }} />}
      {children}
    </View>
  )
}

// ---------------------------------------------------------------------------
// FlatList
// ---------------------------------------------------------------------------

function usesScrollFallback(props: Record<string, unknown>): boolean {
  if (props.inverted === true) return true
  if (props.scrollEnabled === false) return true
  if (snaps(props as ScrollViewProps)) return true
  return false
}

export function FlatList<Item>(props: FlatListProps<Item>) {
  if (usesScrollFallback(props)) {
    return <FallbackFlatList {...props} />
  }
  return <RecycledFlatList {...props} />
}

function RecycledFlatList<Item>(props: FlatListProps<Item>) {
  const {
    data, renderItem, keyExtractor, ItemSeparatorComponent, ListHeaderComponent, ListFooterComponent,
    ListEmptyComponent, ListHeaderComponentStyle, ListFooterComponentStyle, numColumns, columnWrapperStyle,
    CellRendererComponent, getItemLayout, onViewableItemsChanged, viewabilityConfig, extraData,
    estimatedItemSize, refreshControl, showsVerticalScrollIndicator, showsHorizontalScrollIndicator,
    onEndReached, onEndReachedThreshold, ref, ...scroll
  } = props

  const items = data ?? []
  const horizontal = scroll.horizontal === true
  const columns = numColumns !== undefined && numColumns > 1 ? Math.floor(numColumns) : 1
  const estimate = estimatedItemSize !== undefined && Number.isFinite(estimatedItemSize) && estimatedItemSize > 0
    ? estimatedItemSize
    : DEFAULT_ESTIMATED_ITEM_SIZE

  const box = extractListContentBox(scroll.contentContainerStyle, horizontal)
  const built = buildFlatListItems({
    items: items,
    numColumns: columns,
    keyExtractor: keyExtractor,
    hasHeader: hasSlot(ListHeaderComponent),
    hasFooter: hasSlot(ListFooterComponent),
    hasEmpty: hasSlot(ListEmptyComponent),
    extraData: extraData,
  })

  const [dataSource] = useState(() => {
    const source = new ListDataSource<FlatListItemTypes<Item>>({
      isContentEqualByType: {
        header: () => true,
        footer: () => true,
        empty: () => true,
        row: (a, b) => {
          if (
            a.data.startIndex !== b.data.startIndex ||
            a.data.isLast !== b.data.isLast ||
            a.data.extraData !== b.data.extraData ||
            a.data.items.length !== b.data.items.length
          ) {
            return false
          }
          for (let i = 0; i < a.data.items.length; i++) {
            if (a.data.items[i] !== b.data.items[i]) return false
          }
          return true
        },
      },
    })
    source.replaceData(built.entries, false)
    return source
  })

  const syncedOnce = useRef(false)
  useLayoutEffect(() => {
    if (!syncedOnce.current) {
      syncedOnce.current = true
      return
    }
    dataSource.replaceData(built.entries, false)
  })

  useLayoutEffect(() => () => dataSource.release(), [dataSource])

  const containerRef = useRef<NativeHandle | null>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const headerExtent = useRef(0)
  const measuredRowExtents = useRef(new Map<number, number>())
  const scrollOffset = useRef({ x: 0, y: 0 })
  const viewableIndices = useRef<number[]>([])
  const endReached = useRef<EndReachedState>({ sentForCount: -1 })
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const [anchorItem, setAnchorItem] = useState<{ type: keyof FlatListItemTypes<Item>; key: string; alignment: number } | undefined>(undefined)

  const latest = useRef({
    items: items,
    built: built,
    box: box,
    horizontal: horizontal,
    columns: columns,
    estimate: estimate,
    getItemLayout: getItemLayout,
    onViewableItemsChanged: onViewableItemsChanged,
    viewabilityConfig: viewabilityConfig,
    onEndReached: onEndReached,
    onEndReachedThreshold: onEndReachedThreshold,
    keyExtractor: keyExtractor,
    onScroll: scroll.onScroll as ScrollViewProps['onScroll'],
    onLayout: scroll.onLayout as ScrollViewProps['onLayout'],
    ListHeaderComponent: ListHeaderComponent,
    ListFooterComponent: ListFooterComponent,
    ListEmptyComponent: ListEmptyComponent,
    ListHeaderComponentStyle: ListHeaderComponentStyle,
    ListFooterComponentStyle: ListFooterComponentStyle,
    ItemSeparatorComponent: ItemSeparatorComponent,
    CellRendererComponent: CellRendererComponent,
    columnWrapperStyle: columnWrapperStyle,
    renderItem: renderItem,
  })
  latest.current = {
    items: items,
    built: built,
    box: box,
    horizontal: horizontal,
    columns: columns,
    estimate: estimate,
    getItemLayout: getItemLayout,
    onViewableItemsChanged: onViewableItemsChanged,
    viewabilityConfig: viewabilityConfig,
    onEndReached: onEndReached,
    onEndReachedThreshold: onEndReachedThreshold,
    keyExtractor: keyExtractor,
    onScroll: scroll.onScroll as ScrollViewProps['onScroll'],
    onLayout: scroll.onLayout as ScrollViewProps['onLayout'],
    ListHeaderComponent: ListHeaderComponent,
    ListFooterComponent: ListFooterComponent,
    ListEmptyComponent: ListEmptyComponent,
    ListHeaderComponentStyle: ListHeaderComponentStyle,
    ListFooterComponentStyle: ListFooterComponentStyle,
    ItemSeparatorComponent: ItemSeparatorComponent,
    CellRendererComponent: CellRendererComponent,
    columnWrapperStyle: columnWrapperStyle,
    renderItem: renderItem,
  }

  const requestAnchor = (type: keyof FlatListItemTypes<Item>, key: string, alignment: number) => {
    const clamped = clampAlignment(alignment)
    setAnchorItem(prev => {
      if (prev !== undefined && prev.type === type && prev.key === key && prev.alignment === clamped) {
        queueMicrotask(() => setAnchorItem({ type: type, key: key, alignment: clamped }))
        return undefined
      }
      return { type: type, key: key, alignment: clamped }
    })
  }

  const reportViewable = () => {
    const cur = latest.current
    const callback = cur.onViewableItemsChanged
    if (callback === undefined || callback === null) return
    const viewSize = cur.horizontal ? viewport.width : viewport.height
    if (viewSize <= 0 || cur.items.length === 0) return

    const pos = cur.horizontal ? scrollOffset.current.x : scrollOffset.current.y
    const leadingPadding = cur.horizontal ? cur.box.contentPadding.left : cur.box.contentPadding.top
    const leading = leadingPadding + (hasSlot(cur.ListHeaderComponent) ? headerExtent.current + cur.box.itemGap : 0)
    const threshold = cur.viewabilityConfig?.itemVisiblePercentThreshold ?? cur.viewabilityConfig?.viewAreaCoveragePercentThreshold ?? 0

    let runningOffset = leading
    const rowOffsets: Array<{ offset: number; length: number }> = []
    if (cur.getItemLayout === undefined) {
      const rowCount = Math.ceil(cur.items.length / cur.columns)
      for (let r = 0; r < rowCount; r++) {
        const len = measuredRowExtents.current.get(r * cur.columns) ?? cur.estimate
        rowOffsets.push({ offset: runningOffset, length: len })
        runningOffset += len + cur.box.itemGap
      }
    }

    const next = computeViewableIndices({
      offset: pos,
      viewport: viewSize,
      count: cur.items.length,
      thresholdPercent: threshold,
      getItemExtent(index) {
        if (cur.getItemLayout !== undefined) {
          const layout = cur.getItemLayout(cur.items, index)
          return { offset: leading + layout.offset, length: layout.length }
        }
        const rowIdx = Math.floor(index / cur.columns)
        return rowOffsets[rowIdx] ?? { offset: leading + rowIdx * cur.estimate, length: cur.estimate }
      },
    })

    const diff = diffViewableIndices(viewableIndices.current, next, (at, isViewable) => {
      const item = cur.items[at]
      if (item === undefined) return undefined
      return { item: item, key: keyOf(item, at, cur.keyExtractor), index: at, isViewable: isViewable }
    })
    if (diff === undefined) return
    viewableIndices.current = next
    callback(diff)
  }

  // `onEndReached`: the content length comes from the rows measured so far, since the native
  // list reports only its offset.
  const reportEndReached = () => {
    const cur = latest.current
    const callback = cur.onEndReached
    if (callback === undefined || callback === null) return
    const viewSize = cur.horizontal ? viewportRef.current.width : viewportRef.current.height
    const pos = cur.horizontal ? scrollOffset.current.x : scrollOffset.current.y
    const padding = cur.horizontal
      ? cur.box.contentPadding.left + cur.box.contentPadding.right
      : cur.box.contentPadding.top + cur.box.contentPadding.bottom
    const leading = padding + (hasSlot(cur.ListHeaderComponent) ? headerExtent.current + cur.box.itemGap : 0)
    let length: number
    if (cur.getItemLayout !== undefined && cur.items.length > 0) {
      const last = cur.getItemLayout(cur.items, cur.items.length - 1)
      length = leading + last.offset + last.length
    } else {
      length = estimateContentLength({
        count: Math.ceil(cur.items.length / cur.columns),
        measured: row => measuredRowExtents.current.get(row * cur.columns),
        estimate: cur.estimate,
        gap: cur.box.itemGap,
        fixed: leading,
      })
    }
    const distance = length - (pos + viewSize)
    if (shouldCallOnEndReached(endReached.current, {
      distanceFromEnd: distance,
      viewport: viewSize,
      threshold: cur.onEndReachedThreshold,
      itemCount: cur.items.length,
    })) {
      callback({ distanceFromEnd: distance })
    }
  }

  // The native list binds the last row to a cell only as the end comes near, so that row mounting
  // calls `onEndReached` too. The offset alone is not enough: on iOS the native list counts rows it
  // has not laid out lately at its estimated size, so once new rows arrive its offset at the end can
  // sit far short of the measured length (about half of it at the end of a 60-row feed), and the
  // end never comes within the threshold.
  const reportLastRowMounted = useRef(() => {
    const cur = latest.current
    const callback = cur.onEndReached
    if (callback === undefined || callback === null) return
    if (shouldCallOnLastRow(endReached.current, cur.items.length)) callback({ distanceFromEnd: 0 })
  }).current

  useLayoutEffect(() => {
    reportViewable()
    reportEndReached()
  })

  useImperativeHandle(ref, () => {
    const scrollToIndexImpl = (params: { index: number; viewPosition?: number }) => {
      const cur = latest.current
      if (cur.items.length === 0) return
      const clampedIndex = Math.max(0, Math.min(cur.items.length - 1, Math.floor(params.index)))
      const anchor = cur.built.indexToAnchor.get(clampedIndex)
      if (anchor === undefined) return
      requestAnchor(anchor.type, anchor.key, params.viewPosition ?? 0)
    }

    const scrollToOffsetImpl = (targetOffset: number) => {
      const cur = latest.current
      const entries = cur.built.entries
      if (entries.length === 0) return
      if (targetOffset <= 0) {
        const first = entries[0]!
        requestAnchor(first.type, first.key, 0)
        return
      }
      if (cur.items.length === 0) {
        const last = entries[entries.length - 1]!
        requestAnchor(last.type, last.key, 1)
        return
      }
      let targetIndex = cur.items.length - 1
      if (cur.getItemLayout !== undefined) {
        for (let i = 0; i < cur.items.length; i++) {
          const layout = cur.getItemLayout(cur.items, i)
          if (layout.offset + layout.length > targetOffset) {
            targetIndex = i
            break
          }
        }
      } else {
        const leadingPadding = cur.horizontal ? cur.box.contentPadding.left : cur.box.contentPadding.top
        let cursor = leadingPadding + (hasSlot(cur.ListHeaderComponent) ? headerExtent.current + cur.box.itemGap : 0)
        for (let start = 0; start < cur.items.length; start += cur.columns) {
          const len = measuredRowExtents.current.get(start) ?? cur.estimate
          if (cursor + len > targetOffset) {
            targetIndex = start
            break
          }
          cursor += len + cur.box.itemGap
        }
      }
      scrollToIndexImpl({ index: targetIndex, viewPosition: 0 })
    }

    const handle: FlatListHandle = {
      get native() {
        return containerRef.current?.native ?? null
      },
      measure: callback => containerRef.current?.measure(callback),
      measureInWindow: callback => containerRef.current?.measureInWindow(callback),
      measureLayout: (relativeTo, onSuccess, onFail) => containerRef.current?.measureLayout(relativeTo, onSuccess, onFail),
      getBoundingClientRect: () => containerRef.current?.getBoundingClientRect() ?? { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
      setNativeProps() {},
      focus() {},
      blur() {},
      scrollTo(target, y) {
        const to = typeof target === 'number' ? { y: target, x: typeof y === 'number' ? y : 0 } : (target ?? {})
        scrollToOffsetImpl(latest.current.horizontal ? (to.x ?? 0) : (to.y ?? 0))
      },
      scrollToEnd() {
        const entries = latest.current.built.entries
        if (entries.length === 0) return
        const last = entries[entries.length - 1]!
        requestAnchor(last.type, last.key, 1)
      },
      flashScrollIndicators() {},
      getScrollableNode: () => containerRef.current?.native ?? null,
      getInnerViewNode: () => containerRef.current?.native ?? null,
      getScrollResponder: () => handle,
      getNativeScrollRef: () => handle,
      recordInteraction() {},
      scrollToOffset: params => scrollToOffsetImpl(params.offset),
      scrollToIndex: params => scrollToIndexImpl(params),
      scrollToItem(params) {
        const index = latest.current.items.indexOf(params.item as Item)
        if (index >= 0) scrollToIndexImpl({ index: index, viewPosition: params.viewPosition })
      },
    }
    return handle
  }, [])

  const latestOnRefresh = useRef<() => void>(() => {})
  const hostRefresh = toHostRefreshControl(refreshControl, horizontal, latestOnRefresh)

  const handleScroll = (event: ScrollEvent) => {
    const moved = Math.abs(event.contentOffset.x - scrollOffset.current.x) + Math.abs(event.contentOffset.y - scrollOffset.current.y)
    scrollOffset.current = event.contentOffset
    if (moved > 1) releasePresses()
    reportViewable()
    reportEndReached()
    const onScroll = latest.current.onScroll
    if (onScroll === undefined) return
    const cur = latest.current
    const estimatedContentExtent = cur.items.length * (cur.estimate + cur.box.itemGap)
    onScroll({
      nativeEvent: {
        contentOffset: { x: event.contentOffset.x, y: event.contentOffset.y },
        contentSize: cur.horizontal
          ? { width: Math.max(viewport.width, estimatedContentExtent), height: viewport.height }
          : { width: viewport.width, height: Math.max(viewport.height, estimatedContentExtent) },
        layoutMeasurement: { width: viewport.width, height: viewport.height },
        contentInset: ZERO_INSET,
      },
    })
  }

  const handleContainerLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    setViewport(prev => (prev.width === width && prev.height === height ? prev : { width: width, height: height }))
    latest.current.onLayout?.(event)
  }

  const cellFrameStyle = horizontal
    ? undefined
    : (box.cellPaddingLeft > 0 || box.cellPaddingRight > 0 || box.maxWidth !== undefined)
      ? {
          width: '100%' as const,
          ...(box.maxWidth !== undefined ? { maxWidth: box.maxWidth } : null),
          ...(box.alignSelf !== undefined ? { alignSelf: box.alignSelf } : box.maxWidth !== undefined ? { alignSelf: 'center' as const } : null),
          ...(box.cellPaddingLeft > 0 ? { paddingLeft: box.cellPaddingLeft } : null),
          ...(box.cellPaddingRight > 0 ? { paddingRight: box.cellPaddingRight } : null),
        }
      : undefined

  // Rebuilt whenever render inputs change so mounted cell portals re-render immediately in place
  // without forcing native snapshot reloads.
  const renderers: ListRenderers<FlatListItemTypes<Item>> = {
    header: () => {
      const cur = latest.current
      const content = renderSlot(cur.ListHeaderComponent)
      if (content === null) return null
      const gapStyle = cur.box.itemGap > 0 && cur.items.length > 0
        ? (horizontal ? { marginRight: cur.box.itemGap } : { marginBottom: cur.box.itemGap })
        : null
      return (
        <View
          style={[cellFrameStyle, cur.ListHeaderComponentStyle, gapStyle]}
          onLayout={event => {
            headerExtent.current = horizontal ? event.nativeEvent.layout.width : event.nativeEvent.layout.height
          }}
        >
          {content}
        </View>
      )
    },
    row: ({ item: entry }) => {
      const cur = latest.current
      const { items: rowItems, startIndex, isLast } = entry.data
      const Separator = cur.ItemSeparatorComponent ?? undefined
      const Cell = cur.CellRendererComponent ?? undefined
      const gapStyle = !isLast && cur.box.itemGap > 0
        ? (horizontal ? { marginRight: cur.box.itemGap } : { marginBottom: cur.box.itemGap })
        : null
      const trackLayout = cur.onViewableItemsChanged != null || cur.onEndReached != null
        ? (event: LayoutChangeEvent) => {
            measuredRowExtents.current.set(startIndex, horizontal ? event.nativeEvent.layout.width : event.nativeEvent.layout.height)
            reportEndReached()
          }
        : undefined
      const lastRowMark = isLast && cur.onEndReached != null
        ? <LastRowMounted key={`last-${cur.items.length}`} onMount={reportLastRowMounted} />
        : null

      if (cur.columns === 1) {
        const single = rowItems[0] as Item
        const rendered = cur.renderItem({ item: single, index: startIndex, separators: separators })
        const divider = !isLast && Separator !== undefined ? <Separator /> : null
        const inner = Cell !== undefined
          ? <Cell index={startIndex} item={single} style={horizontal ? HORIZONTAL_CELL : undefined}>{rendered}{divider}{lastRowMark}</Cell>
          : horizontal
            ? <View style={HORIZONTAL_CELL}>{rendered}{divider}{lastRowMark}</View>
            : <>{rendered}{divider}{lastRowMark}</>
        if (cellFrameStyle !== undefined || gapStyle !== null || trackLayout !== undefined) {
          return <View style={[cellFrameStyle, gapStyle]} onLayout={trackLayout}>{inner}</View>
        }
        return inner
      }

      return (
        <View style={[cellFrameStyle, gapStyle]} onLayout={trackLayout}>
          <View style={[{ flexDirection: 'row' }, cur.columnWrapperStyle]}>
            {rowItems.map((rowItem, offset) => (
              <Fragment key={keyOf(rowItem, startIndex + offset, cur.keyExtractor)}>
                {cur.renderItem({ item: rowItem, index: startIndex + offset, separators: separators })}
              </Fragment>
            ))}
          </View>
          {!isLast && Separator !== undefined ? <Separator /> : null}
          {lastRowMark}
        </View>
      )
    },
    empty: () => {
      const cur = latest.current
      const content = renderSlot(cur.ListEmptyComponent)
      if (content === null) return null
      const minHeight = !horizontal && cur.box.flexGrowEmpty && viewport.height > 0
        ? Math.max(0, viewport.height - cur.box.contentPadding.top - cur.box.contentPadding.bottom - headerExtent.current)
        : undefined
      if (cellFrameStyle !== undefined || minHeight !== undefined) {
        return <View style={[cellFrameStyle, minHeight !== undefined ? { minHeight: minHeight } : null]}>{content}</View>
      }
      return content
    },
    footer: () => {
      const cur = latest.current
      const content = renderSlot(cur.ListFooterComponent)
      if (content === null) return null
      const gapStyle = cur.box.itemGap > 0 && cur.items.length > 0
        ? (horizontal ? { marginLeft: cur.box.itemGap } : { marginTop: cur.box.itemGap })
        : null
      if (cellFrameStyle !== undefined || cur.ListFooterComponentStyle !== undefined || gapStyle !== null) {
        return <View style={[cellFrameStyle, cur.ListFooterComponentStyle, gapStyle]}>{content}</View>
      }
      return content
    },
  }

  return (
    <View
      ref={containerRef}
      style={listWrapperStyle(scroll.style, box.backgroundColor)}
      onLayout={handleContainerLayout}
      testID={scroll.testID}
      accessibilityLabel={scroll.accessibilityLabel}
      accessibilityRole={scroll.accessibilityRole}
    >
      <List
        dataSource={dataSource}
        renderers={renderers}
        horizontal={horizontal}
        estimatedItemSize={estimate}
        contentPadding={box.contentPadding}
        anchorItem={anchorItem}
        refreshControl={hostRefresh}
        onScroll={handleScroll}
        showsVerticalScrollIndicator={showsVerticalScrollIndicator}
        showsHorizontalScrollIndicator={showsHorizontalScrollIndicator}
        layout={FILLS}
      />
    </View>
  )
}

function FallbackFlatList<Item>(props: FlatListProps<Item>) {
  const {
    data, renderItem, keyExtractor, ItemSeparatorComponent, ListHeaderComponent, ListFooterComponent,
    ListEmptyComponent, ListHeaderComponentStyle, ListFooterComponentStyle, numColumns, columnWrapperStyle,
    inverted, CellRendererComponent, getItemLayout, onViewableItemsChanged, viewabilityConfig: _vc,
    extraData: _extra, estimatedItemSize: _est, onEndReached, onEndReachedThreshold, ref, ...scroll
  } = props
  const items = data ?? []
  const Separator = ItemSeparatorComponent ?? undefined
  const Cell = CellRendererComponent ?? undefined
  const columns = numColumns !== undefined && numColumns > 1 ? numColumns : 1
  const horizontal = scroll.horizontal === true
  const mirror = inverted === true ? (horizontal ? MIRRORED_COLUMNS : MIRRORED_ROWS) : undefined

  const scroller = useRef<ScrollViewHandle | null>(null)
  const metrics = useRef({ offset: 0, viewport: 0, viewable: undefined as number | undefined })
  const latest = useRef({ items: items, getItemLayout: getItemLayout, onViewableItemsChanged: onViewableItemsChanged, keyExtractor: keyExtractor, horizontal: horizontal })
  useLayoutEffect(() => {
    latest.current = { items: items, getItemLayout: getItemLayout, onViewableItemsChanged: onViewableItemsChanged, keyExtractor: keyExtractor, horizontal: horizontal }
  })

  const offsetOf = (index: number): number | undefined => {
    const current = latest.current
    if (current.getItemLayout !== undefined) return current.getItemLayout(current.items, index).offset
    if (current.horizontal && metrics.current.viewport > 0) return index * metrics.current.viewport
    return undefined
  }

  const reportViewable = () => {
    const current = latest.current
    const report = current.onViewableItemsChanged
    const { offset, viewport } = metrics.current
    if (report === undefined || report === null || viewport <= 0 || current.items.length === 0) return
    const middle = offset + viewport / 2
    let index = 0
    if (current.getItemLayout !== undefined) {
      for (let candidate = 0; candidate < current.items.length; candidate++) {
        const layout = current.getItemLayout(current.items, candidate)
        if (layout.offset <= middle) index = candidate
        else break
      }
    } else if (current.horizontal) {
      index = Math.max(0, Math.min(current.items.length - 1, Math.floor(middle / viewport)))
    } else {
      noteUnsupported('FlatList onViewableItemsChanged', 'needs getItemLayout, or a horizontal list of pages')
      return
    }
    const previous = metrics.current.viewable
    if (index === previous) return
    metrics.current.viewable = index
    const token = (at: number, isViewable: boolean): ViewToken<Item> => {
      const item = current.items[at] as Item
      return { item: item, key: keyOf(item, at, current.keyExtractor), index: at, isViewable: isViewable }
    }
    const shown = token(index, true)
    report({
      viewableItems: [shown],
      changed: previous === undefined || previous >= current.items.length ? [shown] : [shown, token(previous, false)],
    })
  }

  useImperativeHandle(ref, () => {
    const scrollToOffset = (offset: number, animated: boolean) => {
      const target = scroller.current
      if (target === null) return
      target.scrollTo(latest.current.horizontal ? { x: offset, animated: animated } : { y: offset, animated: animated })
    }
    return {
      get native() {
        return scroller.current?.native ?? null
      },
      measure: callback => scroller.current?.measure(callback),
      measureInWindow: callback => scroller.current?.measureInWindow(callback),
      measureLayout: (relativeTo, onSuccess, onFail) => scroller.current?.measureLayout(relativeTo, onSuccess, onFail),
      getBoundingClientRect: () => scroller.current?.getBoundingClientRect() ?? { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
      setNativeProps() {},
      focus() {},
      blur() {},
      scrollTo: target => scroller.current?.scrollTo(target),
      scrollToEnd: options => scroller.current?.scrollToEnd(options),
      flashScrollIndicators() {},
      getScrollableNode: () => scroller.current?.getScrollableNode(),
      getInnerViewNode: () => scroller.current?.getInnerViewNode(),
      getScrollResponder: () => scroller.current?.getScrollResponder(),
      getNativeScrollRef: () => scroller.current,
      recordInteraction() {},
      scrollToOffset: params => scrollToOffset(params.offset, params.animated !== false),
      scrollToIndex(params) {
        const offset = offsetOf(params.index)
        if (offset === undefined) {
          noteUnsupported('FlatList.scrollToIndex', 'needs getItemLayout, or a horizontal list of pages')
          return
        }
        scrollToOffset(offset - (params.viewOffset ?? 0), params.animated !== false)
      },
      scrollToItem(params) {
        const index = latest.current.items.indexOf(params.item as Item)
        if (index < 0) return
        const offset = offsetOf(index)
        if (offset !== undefined) scrollToOffset(offset, params.animated !== false)
      },
    }
  }, [])

  const cell = (key: string, index: number, item: Item, last: boolean) => {
    const row = renderItem({ item: item, index: index, separators: separators })
    const divider = !last && Separator !== undefined ? <Separator /> : null
    const style = horizontal ? (mirror === undefined ? HORIZONTAL_CELL : [HORIZONTAL_CELL, mirror]) : mirror
    if (Cell !== undefined) return <Cell key={key} index={index} item={item} style={style}>{row}{divider}</Cell>
    if (style !== undefined) return <View key={key} style={style}>{row}{divider}</View>
    return <Fragment key={key}>{row}{divider}</Fragment>
  }

  let rows: ReactNode
  if (columns === 1) {
    rows = items.map((item, index) => cell(keyOf(item, index, keyExtractor), index, item, index === items.length - 1))
  } else {
    const grouped: ReactNode[] = []
    for (let start = 0; start < items.length; start += columns) {
      grouped.push(
        <View key={keyOf(items[start] as Item, start, keyExtractor)} style={[{ flexDirection: 'row' }, columnWrapperStyle, mirror]}>
          {items.slice(start, start + columns).map((item, offset) => (
            <Fragment key={keyOf(item, start + offset, keyExtractor)}>
              {renderItem({ item: item, index: start + offset, separators: separators })}
            </Fragment>
          ))}
        </View>,
      )
    }
    rows = grouped
  }

  const tracking = onViewableItemsChanged !== undefined && onViewableItemsChanged !== null
  const onScroll = scroll.onScroll as ScrollViewProps['onScroll']
  const onLayout = scroll.onLayout as ScrollViewProps['onLayout']
  const tracked: Partial<ScrollViewProps> = tracking
    ? {
        onScroll(event: NativeScrollEvent) {
          const native = event.nativeEvent
          metrics.current.offset = horizontal ? native.contentOffset.x : native.contentOffset.y
          const viewport = horizontal ? native.layoutMeasurement.width : native.layoutMeasurement.height
          if (viewport > 0) metrics.current.viewport = viewport
          reportViewable()
          onScroll?.(event)
        },
        onLayout(event: LayoutChangeEvent) {
          metrics.current.viewport = horizontal ? event.nativeEvent.layout.width : event.nativeEvent.layout.height
          reportViewable()
          onLayout?.(event)
        },
      }
    : horizontal
      ? {
          onLayout(event: LayoutChangeEvent) {
            metrics.current.viewport = event.nativeEvent.layout.width
            onLayout?.(event)
          },
        }
      : {}

  // `onEndReached` from the scroll view's own content size and viewport.
  const endReached = useRef<EndReachedState>({ sentForCount: -1 })
  const endMetrics = useRef({ offset: 0, viewport: 0, content: 0 })
  const latestEnd = useRef({ onEndReached: onEndReached, threshold: onEndReachedThreshold, count: items.length })
  latestEnd.current = { onEndReached: onEndReached, threshold: onEndReachedThreshold, count: items.length }
  const reportEndReached = () => {
    const { onEndReached: callback, threshold, count } = latestEnd.current
    if (callback === undefined || callback === null) return
    const { offset, viewport, content } = endMetrics.current
    if (content <= 0) return
    const distance = content - (offset + viewport)
    if (shouldCallOnEndReached(endReached.current, { distanceFromEnd: distance, viewport: viewport, threshold: threshold, itemCount: count })) {
      callback({ distanceFromEnd: distance })
    }
  }
  const withEndReached: Partial<ScrollViewProps> = onEndReached === undefined || onEndReached === null
    ? tracked
    : {
        ...tracked,
        onScroll(event: NativeScrollEvent) {
          const native = event.nativeEvent
          endMetrics.current.offset = horizontal ? native.contentOffset.x : native.contentOffset.y
          endMetrics.current.viewport = horizontal ? native.layoutMeasurement.width : native.layoutMeasurement.height
          endMetrics.current.content = horizontal ? native.contentSize.width : native.contentSize.height
          reportEndReached()
          ;(tracked.onScroll ?? onScroll)?.(event)
        },
        onLayout(event: LayoutChangeEvent) {
          endMetrics.current.viewport = horizontal ? event.nativeEvent.layout.width : event.nativeEvent.layout.height
          reportEndReached()
          ;(tracked.onLayout ?? onLayout)?.(event)
        },
        onContentSizeChange(width: number, height: number) {
          endMetrics.current.content = horizontal ? width : height
          reportEndReached()
          ;(scroll as ScrollViewProps).onContentSizeChange?.(width, height)
        },
      }

  const header = renderSlot(ListHeaderComponent)
  const footer = renderSlot(ListFooterComponent)
  const list = (
    <ScrollView {...scroll} {...withEndReached} style={mirror === undefined ? scroll.style : [FILLS, mirror]} __noEdgeEffects={mirror !== undefined} ref={scroller}>
      {header === null ? null : ListHeaderComponentStyle === undefined && mirror === undefined ? header : <View style={[ListHeaderComponentStyle, mirror]}>{header}</View>}
      {items.length === 0 ? (mirror === undefined ? renderSlot(ListEmptyComponent) : <View style={mirror}>{renderSlot(ListEmptyComponent)}</View>) : rows}
      {footer === null ? null : ListFooterComponentStyle === undefined && mirror === undefined ? footer : <View style={[ListFooterComponentStyle, mirror]}>{footer}</View>}
    </ScrollView>
  )
  return mirror === undefined ? list : <BelowBars style={scroll.style}>{list}</BelowBars>
}

// ---------------------------------------------------------------------------
// SectionList
// ---------------------------------------------------------------------------

export function SectionList<Item, Section extends SectionBase<Item>>(props: SectionListProps<Item, Section>) {
  if ((props as { onEndReached?: unknown }).onEndReached != null) {
    noteUnsupported('SectionList onEndReached', 'FlatList calls it; SectionList does not yet')
  }
  if (usesScrollFallback(props)) {
    return <FallbackSectionList {...props} />
  }
  return <RecycledSectionList {...props} />
}

function RecycledSectionList<Item, Section extends SectionBase<Item>>(props: SectionListProps<Item, Section>) {
  const {
    sections, renderItem, renderSectionHeader, renderSectionFooter, keyExtractor, ItemSeparatorComponent,
    SectionSeparatorComponent, ListHeaderComponent, ListFooterComponent, ListEmptyComponent,
    ListHeaderComponentStyle, ListFooterComponentStyle, stickySectionHeadersEnabled, extraData,
    estimatedItemSize, onViewableItemsChanged, viewabilityConfig, refreshControl,
    showsVerticalScrollIndicator, showsHorizontalScrollIndicator, ref, ...scroll
  } = props

  const horizontal = scroll.horizontal === true
  const stickyEnabled = !horizontal && (stickySectionHeadersEnabled ?? (Platform.OS === 'ios')) && renderSectionHeader !== undefined
  const estimate = estimatedItemSize !== undefined && Number.isFinite(estimatedItemSize) && estimatedItemSize > 0
    ? estimatedItemSize
    : DEFAULT_ESTIMATED_ITEM_SIZE

  const box = extractListContentBox(scroll.contentContainerStyle, horizontal)
  const built = buildSectionListItems({
    sections: sections,
    keyExtractor: keyExtractor,
    hasHeader: hasSlot(ListHeaderComponent),
    hasFooter: hasSlot(ListFooterComponent),
    hasEmpty: hasSlot(ListEmptyComponent),
    hasSectionHeader: renderSectionHeader !== undefined,
    hasSectionFooter: renderSectionFooter !== undefined,
    extraData: extraData,
  })

  const [dataSource] = useState(() => {
    const source = new ListDataSource<SectionListItemTypes<Item, Section>>({
      isContentEqualByType: {
        header: () => true,
        footer: () => true,
        empty: () => true,
        sectionHeader: (a, b) =>
          a.data.section === b.data.section &&
          a.data.sectionIndex === b.data.sectionIndex &&
          a.data.extraData === b.data.extraData,
        sectionFooter: (a, b) =>
          a.data.section === b.data.section &&
          a.data.sectionIndex === b.data.sectionIndex &&
          a.data.extraData === b.data.extraData,
        item: (a, b) =>
          a.data.item === b.data.item &&
          a.data.itemIndex === b.data.itemIndex &&
          a.data.section === b.data.section &&
          a.data.sectionIndex === b.data.sectionIndex &&
          a.data.isFirstInSection === b.data.isFirstInSection &&
          a.data.isLastInSection === b.data.isLastInSection &&
          a.data.extraData === b.data.extraData,
      },
    })
    source.replaceData(built.entries, false)
    return source
  })

  const syncedOnce = useRef(false)
  useLayoutEffect(() => {
    if (!syncedOnce.current) {
      syncedOnce.current = true
      return
    }
    dataSource.replaceData(built.entries, false)
  })

  useLayoutEffect(() => () => dataSource.release(), [dataSource])

  const containerRef = useRef<NativeHandle | null>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const measuredHeights = useRef(new Map<string, number>())
  const scrollOffset = useRef({ x: 0, y: 0 })
  const [anchorItem, setAnchorItem] = useState<{ type: keyof SectionListItemTypes<Item, Section>; key: string; alignment: number } | undefined>(undefined)
  const [stickySectionIndex, setStickySectionIndex] = useState<number | undefined>(undefined)
  const stickyOverlayDirect = useDirectStyle()
  const lastStickyTranslate = useRef(0)
  const viewableIndices = useRef<number[]>([])

  const latest = useRef({
    sections: sections,
    built: built,
    box: box,
    horizontal: horizontal,
    stickyEnabled: stickyEnabled,
    estimate: estimate,
    keyExtractor: keyExtractor,
    renderItem: renderItem,
    renderSectionHeader: renderSectionHeader,
    renderSectionFooter: renderSectionFooter,
    ItemSeparatorComponent: ItemSeparatorComponent,
    SectionSeparatorComponent: SectionSeparatorComponent,
    ListHeaderComponent: ListHeaderComponent,
    ListFooterComponent: ListFooterComponent,
    ListEmptyComponent: ListEmptyComponent,
    ListHeaderComponentStyle: ListHeaderComponentStyle,
    ListFooterComponentStyle: ListFooterComponentStyle,
    onViewableItemsChanged: onViewableItemsChanged,
    viewabilityConfig: viewabilityConfig,
    onScroll: scroll.onScroll as ScrollViewProps['onScroll'],
    onLayout: scroll.onLayout as ScrollViewProps['onLayout'],
  })
  latest.current = {
    sections: sections,
    built: built,
    box: box,
    horizontal: horizontal,
    stickyEnabled: stickyEnabled,
    estimate: estimate,
    keyExtractor: keyExtractor,
    renderItem: renderItem,
    renderSectionHeader: renderSectionHeader,
    renderSectionFooter: renderSectionFooter,
    ItemSeparatorComponent: ItemSeparatorComponent,
    SectionSeparatorComponent: SectionSeparatorComponent,
    ListHeaderComponent: ListHeaderComponent,
    ListFooterComponent: ListFooterComponent,
    ListEmptyComponent: ListEmptyComponent,
    ListHeaderComponentStyle: ListHeaderComponentStyle,
    ListFooterComponentStyle: ListFooterComponentStyle,
    onViewableItemsChanged: onViewableItemsChanged,
    viewabilityConfig: viewabilityConfig,
    onScroll: scroll.onScroll as ScrollViewProps['onScroll'],
    onLayout: scroll.onLayout as ScrollViewProps['onLayout'],
  }

  const requestAnchor = (type: keyof SectionListItemTypes<Item, Section>, key: string, alignment: number) => {
    const clamped = clampAlignment(alignment)
    setAnchorItem(prev => {
      if (prev !== undefined && prev.type === type && prev.key === key && prev.alignment === clamped) {
        queueMicrotask(() => setAnchorItem({ type: type, key: key, alignment: clamped }))
        return undefined
      }
      return { type: type, key: key, alignment: clamped }
    })
  }

  const updateStickyHeader = (scrollY: number) => {
    const cur = latest.current
    if (!cur.stickyEnabled || cur.built.sectionHeaderIndices.length === 0) {
      setStickySectionIndex(prev => (prev === undefined ? prev : undefined))
      return
    }
    let y = cur.box.contentPadding.top
    const headerLayouts: StickySectionLayout[] = []
    for (let i = 0; i < cur.built.entries.length; i++) {
      const entry = cur.built.entries[i]!
      const measured = measuredHeights.current.get(`${entry.type}:${entry.key}`) ?? cur.estimate
      if (entry.type === 'sectionHeader') {
        headerLayouts.push({ sectionIndex: entry.data.sectionIndex, y: y, height: measured })
      }
      y += measured + cur.box.itemGap
    }
    const active = findActiveStickySection(scrollY, headerLayouts)
    if (active === undefined) {
      setStickySectionIndex(prev => (prev === undefined ? prev : undefined))
      if (lastStickyTranslate.current !== 0) {
        lastStickyTranslate.current = 0
        stickyOverlayDirect.apply(undefined)
      }
      return
    }
    setStickySectionIndex(prev => (prev === active.sectionIndex ? prev : active.sectionIndex))
    if (active.translateY !== lastStickyTranslate.current) {
      lastStickyTranslate.current = active.translateY
      stickyOverlayDirect.apply(
        active.translateY === 0 ? undefined : { transform: [{ translateY: active.translateY }] },
      )
    }
  }

  useLayoutEffect(() => {
    stickyOverlayDirect.rendered(undefined)
  }, [stickyOverlayDirect, stickySectionIndex])

  useImperativeHandle(ref, () => {
    const scrollToOffsetImpl = (targetOffset: number) => {
      const cur = latest.current
      const entries = cur.built.entries
      if (entries.length === 0) return
      if (targetOffset <= 0) {
        const first = entries[0]!
        requestAnchor(first.type, first.key, 0)
        return
      }
      let cursor = cur.horizontal ? cur.box.contentPadding.left : cur.box.contentPadding.top
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]!
        const extent = measuredHeights.current.get(`${entry.type}:${entry.key}`) ?? cur.estimate
        if (cursor + extent > targetOffset) {
          requestAnchor(entry.type, entry.key, 0)
          return
        }
        cursor += extent + cur.box.itemGap
      }
      const last = entries[entries.length - 1]!
      requestAnchor(last.type, last.key, 1)
    }

    const handle: SectionListHandle = {
      get native() {
        return containerRef.current?.native ?? null
      },
      measure: callback => containerRef.current?.measure(callback),
      measureInWindow: callback => containerRef.current?.measureInWindow(callback),
      measureLayout: (relativeTo, onSuccess, onFail) => containerRef.current?.measureLayout(relativeTo, onSuccess, onFail),
      getBoundingClientRect: () => containerRef.current?.getBoundingClientRect() ?? { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
      setNativeProps() {},
      focus() {},
      blur() {},
      scrollTo(target, y) {
        const to = typeof target === 'number' ? { y: target, x: typeof y === 'number' ? y : 0 } : (target ?? {})
        scrollToOffsetImpl(latest.current.horizontal ? (to.x ?? 0) : (to.y ?? 0))
      },
      scrollToEnd() {
        const entries = latest.current.built.entries
        if (entries.length === 0) return
        const last = entries[entries.length - 1]!
        requestAnchor(last.type, last.key, 1)
      },
      flashScrollIndicators() {},
      getScrollableNode: () => containerRef.current?.native ?? null,
      getInnerViewNode: () => containerRef.current?.native ?? null,
      getScrollResponder: () => handle,
      getNativeScrollRef: () => handle,
      recordInteraction() {},
      scrollToOffset: params => scrollToOffsetImpl(params.offset),
      scrollToLocation(params) {
        const cur = latest.current
        const exact = cur.built.locationToAnchor.get(`${params.sectionIndex}:${params.itemIndex}`)
        const fallbackHeader = cur.built.locationToAnchor.get(`${params.sectionIndex}:-1`)
        const target = exact ?? fallbackHeader
        if (target !== undefined) {
          requestAnchor(target.type, target.key, params.viewPosition ?? 0)
        }
      },
    }
    return handle
  }, [])

  const latestOnRefresh = useRef<() => void>(() => {})
  const hostRefresh = toHostRefreshControl(refreshControl, horizontal, latestOnRefresh)

  const handleScroll = (event: ScrollEvent) => {
    const moved = Math.abs(event.contentOffset.x - scrollOffset.current.x) + Math.abs(event.contentOffset.y - scrollOffset.current.y)
    scrollOffset.current = event.contentOffset
    if (moved > 1) releasePresses()
    if (latest.current.stickyEnabled) updateStickyHeader(event.contentOffset.y)

    const cur = latest.current
    if (cur.onViewableItemsChanged != null && viewport.height > 0 && cur.built.entries.length > 0) {
      const viewSize = cur.horizontal ? viewport.width : viewport.height
      const pos = cur.horizontal ? event.contentOffset.x : event.contentOffset.y
      const threshold = cur.viewabilityConfig?.itemVisiblePercentThreshold ?? cur.viewabilityConfig?.viewAreaCoveragePercentThreshold ?? 0
      let running = cur.horizontal ? cur.box.contentPadding.left : cur.box.contentPadding.top
      const extents = cur.built.entries.map(entry => {
        const length = measuredHeights.current.get(`${entry.type}:${entry.key}`) ?? cur.estimate
        const out = { offset: running, length: length }
        running += length + cur.box.itemGap
        return out
      })
      const next = computeViewableIndices({
        offset: pos,
        viewport: viewSize,
        count: cur.built.entries.length,
        thresholdPercent: threshold,
        getItemExtent: i => extents[i] ?? { offset: 0, length: cur.estimate },
      }).filter(i => cur.built.entries[i]?.type === 'item')
      const diff = diffViewableIndices(viewableIndices.current, next, (at, isViewable) => {
        const entry = cur.built.entries[at]
        if (entry === undefined || entry.type !== 'item') return undefined
        return { item: entry.data.item, key: entry.key, index: entry.data.itemIndex, isViewable: isViewable }
      })
      if (diff !== undefined) {
        viewableIndices.current = next
        cur.onViewableItemsChanged(diff)
      }
    }

    const onScroll = cur.onScroll
    if (onScroll === undefined) return
    const estimatedContentExtent = cur.built.entries.length * (cur.estimate + cur.box.itemGap)
    onScroll({
      nativeEvent: {
        contentOffset: { x: event.contentOffset.x, y: event.contentOffset.y },
        contentSize: cur.horizontal
          ? { width: Math.max(viewport.width, estimatedContentExtent), height: viewport.height }
          : { width: viewport.width, height: Math.max(viewport.height, estimatedContentExtent) },
        layoutMeasurement: { width: viewport.width, height: viewport.height },
        contentInset: ZERO_INSET,
      },
    })
  }

  const handleContainerLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    setViewport(prev => (prev.width === width && prev.height === height ? prev : { width: width, height: height }))
    latest.current.onLayout?.(event)
  }

  const cellFrameStyle = horizontal
    ? undefined
    : (box.cellPaddingLeft > 0 || box.cellPaddingRight > 0 || box.maxWidth !== undefined)
      ? {
          width: '100%' as const,
          ...(box.maxWidth !== undefined ? { maxWidth: box.maxWidth } : null),
          ...(box.alignSelf !== undefined ? { alignSelf: box.alignSelf } : box.maxWidth !== undefined ? { alignSelf: 'center' as const } : null),
          ...(box.cellPaddingLeft > 0 ? { paddingLeft: box.cellPaddingLeft } : null),
          ...(box.cellPaddingRight > 0 ? { paddingRight: box.cellPaddingRight } : null),
        }
      : undefined

  const measureKey = (key: string) =>
    (stickyEnabled || onViewableItemsChanged != null)
      ? (event: LayoutChangeEvent) => {
          const extent = horizontal ? event.nativeEvent.layout.width : event.nativeEvent.layout.height
          if (measuredHeights.current.get(key) === extent) return
          measuredHeights.current.set(key, extent)
          if (latest.current.stickyEnabled) updateStickyHeader(scrollOffset.current.y)
        }
      : undefined

  const renderers: ListRenderers<SectionListItemTypes<Item, Section>> = {
    header: ({ item: entry }) => {
      const cur = latest.current
      const content = renderSlot(cur.ListHeaderComponent)
      if (content === null) return null
      const gapStyle = cur.box.itemGap > 0 && cur.sections.length > 0 ? { marginBottom: cur.box.itemGap } : null
      return (
        <View
          style={[cellFrameStyle, cur.ListHeaderComponentStyle, gapStyle]}
          onLayout={event => {
            measuredHeights.current.set(`header:${entry.key}`, horizontal ? event.nativeEvent.layout.width : event.nativeEvent.layout.height)
            if (cur.stickyEnabled) updateStickyHeader(scrollOffset.current.y)
          }}
        >
          {content}
        </View>
      )
    },
    sectionHeader: ({ item: entry }) => {
      const cur = latest.current
      const content = cur.renderSectionHeader?.({ section: entry.data.section })
      if (content === null || content === undefined) return null
      const SectionSep = cur.SectionSeparatorComponent ?? undefined
      const gapStyle = cur.box.itemGap > 0 ? { marginBottom: cur.box.itemGap } : null
      const onCellLayout = measureKey(`sectionHeader:${entry.key}`)
      if (cellFrameStyle !== undefined || gapStyle !== null || SectionSep !== undefined || onCellLayout !== undefined) {
        return (
          <View style={[cellFrameStyle, gapStyle]} onLayout={onCellLayout}>
            {entry.data.sectionIndex > 0 && SectionSep !== undefined ? <SectionSep /> : null}
            {content}
          </View>
        )
      }
      return content
    },
    item: ({ item: entry }) => {
      const cur = latest.current
      const { item, itemIndex, section, isFirstInSection, isLastInSection } = entry.data
      const Separator = cur.ItemSeparatorComponent ?? undefined
      const rendered = cur.renderItem({ item: item, index: itemIndex, section: section, separators: separators })
      const divider = !isFirstInSection && Separator !== undefined ? <Separator /> : null
      const gapStyle = !isLastInSection && cur.box.itemGap > 0
        ? (horizontal ? { marginRight: cur.box.itemGap } : { marginBottom: cur.box.itemGap })
        : null
      const onCellLayout = measureKey(`item:${entry.key}`)
      if (cellFrameStyle !== undefined || gapStyle !== null || onCellLayout !== undefined) {
        return <View style={[cellFrameStyle, gapStyle]} onLayout={onCellLayout}>{divider}{rendered}</View>
      }
      return divider === null ? rendered : <>{divider}{rendered}</>
    },
    sectionFooter: ({ item: entry }) => {
      const cur = latest.current
      const content = cur.renderSectionFooter?.({ section: entry.data.section })
      if (content === null || content === undefined) return null
      const gapStyle = cur.box.itemGap > 0 ? { marginBottom: cur.box.itemGap } : null
      const onCellLayout = measureKey(`sectionFooter:${entry.key}`)
      if (cellFrameStyle !== undefined || gapStyle !== null || onCellLayout !== undefined) {
        return <View style={[cellFrameStyle, gapStyle]} onLayout={onCellLayout}>{content}</View>
      }
      return content
    },
    empty: () => {
      const cur = latest.current
      const content = renderSlot(cur.ListEmptyComponent)
      if (content === null) return null
      const headerHeight = measuredHeights.current.get('header:__header__') ?? 0
      const minHeight = !horizontal && cur.box.flexGrowEmpty && viewport.height > 0
        ? Math.max(0, viewport.height - cur.box.contentPadding.top - cur.box.contentPadding.bottom - headerHeight)
        : undefined
      if (cellFrameStyle !== undefined || minHeight !== undefined) {
        return <View style={[cellFrameStyle, minHeight !== undefined ? { minHeight: minHeight } : null]}>{content}</View>
      }
      return content
    },
    footer: ({ item: entry }) => {
      const cur = latest.current
      const content = renderSlot(cur.ListFooterComponent)
      if (content === null) return null
      const onCellLayout = measureKey(`footer:${entry.key}`)
      if (cellFrameStyle !== undefined || cur.ListFooterComponentStyle !== undefined || onCellLayout !== undefined) {
        return <View style={[cellFrameStyle, cur.ListFooterComponentStyle]} onLayout={onCellLayout}>{content}</View>
      }
      return content
    },
  }

  const stickySection = stickyEnabled && stickySectionIndex !== undefined ? sections[stickySectionIndex] : undefined

  return (
    <View
      ref={containerRef}
      style={listWrapperStyle(scroll.style, box.backgroundColor)}
      onLayout={handleContainerLayout}
      testID={scroll.testID}
      accessibilityLabel={scroll.accessibilityLabel}
      accessibilityRole={scroll.accessibilityRole}
    >
      <List
        dataSource={dataSource}
        renderers={renderers}
        horizontal={horizontal}
        estimatedItemSize={estimate}
        contentPadding={box.contentPadding}
        anchorItem={anchorItem}
        refreshControl={hostRefresh}
        onScroll={handleScroll}
        showsVerticalScrollIndicator={showsVerticalScrollIndicator}
        showsHorizontalScrollIndicator={showsHorizontalScrollIndicator}
        layout={FILLS}
      />
      {stickySection !== undefined && renderSectionHeader !== undefined ? (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' }}
        >
          <View ref={stickyOverlayDirect.ref} style={cellFrameStyle}>
            {renderSectionHeader({ section: stickySection })}
          </View>
        </View>
      ) : null}
    </View>
  )
}

function FallbackSectionList<Item, Section extends SectionBase<Item>>(props: SectionListProps<Item, Section>) {
  const {
    sections, renderItem, renderSectionHeader, renderSectionFooter, keyExtractor, ItemSeparatorComponent,
    SectionSeparatorComponent, ListHeaderComponent, ListFooterComponent, ListEmptyComponent,
    ListHeaderComponentStyle, ListFooterComponentStyle, stickySectionHeadersEnabled: _sticky,
    extraData: _extra, estimatedItemSize: _est, onViewableItemsChanged: _viewable, viewabilityConfig: _vc,
    ref, ...scroll
  } = props
  const Separator = ItemSeparatorComponent ?? undefined
  const SectionSep = SectionSeparatorComponent ?? undefined
  const scroller = useRef<ScrollViewHandle | null>(null)

  useImperativeHandle(ref, () => ({
    get native() {
      return scroller.current?.native ?? null
    },
    measure: callback => scroller.current?.measure(callback),
    measureInWindow: callback => scroller.current?.measureInWindow(callback),
    measureLayout: (relativeTo, onSuccess, onFail) => scroller.current?.measureLayout(relativeTo, onSuccess, onFail),
    getBoundingClientRect: () => scroller.current?.getBoundingClientRect() ?? { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
    setNativeProps() {},
    focus() {},
    blur() {},
    scrollTo: target => scroller.current?.scrollTo(target),
    scrollToEnd: options => scroller.current?.scrollToEnd(options),
    flashScrollIndicators() {},
    getScrollableNode: () => scroller.current?.getScrollableNode(),
    getInnerViewNode: () => scroller.current?.getInnerViewNode(),
    getScrollResponder: () => scroller.current?.getScrollResponder(),
    getNativeScrollRef: () => scroller.current,
    recordInteraction() {},
    scrollToOffset: params => scroller.current?.scrollTo(scroll.horizontal === true ? { x: params.offset, animated: params.animated !== false } : { y: params.offset, animated: params.animated !== false }),
    scrollToLocation() {},
  }), [scroll.horizontal])

  const header = renderSlot(ListHeaderComponent)
  const footer = renderSlot(ListFooterComponent)
  return (
    <ScrollView {...scroll} ref={scroller}>
      {header === null ? null : ListHeaderComponentStyle === undefined ? header : <View style={ListHeaderComponentStyle}>{header}</View>}
      {sections.length === 0 ? renderSlot(ListEmptyComponent) : sections.map((section, sectionIndex) => (
        <Fragment key={section.key ?? String(sectionIndex)}>
          {sectionIndex > 0 && SectionSep !== undefined ? <SectionSep /> : null}
          {renderSectionHeader?.({ section: section })}
          {section.data.map((item, index) => (
            <Fragment key={keyOf(item, index, keyExtractor)}>
              {index > 0 && Separator !== undefined ? <Separator /> : null}
              {renderItem({ item: item, index: index, section: section, separators: separators })}
            </Fragment>
          ))}
          {renderSectionFooter?.({ section: section })}
        </Fragment>
      ))}
      {footer === null ? null : ListFooterComponentStyle === undefined ? footer : <View style={ListFooterComponentStyle}>{footer}</View>}
    </ScrollView>
  )
}

export const VirtualizedList = FlatList

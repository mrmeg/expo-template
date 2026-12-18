/**
 * `FlatList` and `SectionList` drawn as a scroll view of every row.
 *
 * The template's lists are short. NitroUI's `List` recycles rows natively, but
 * it takes a data source and typed renderers instead of `renderItem`, and its
 * rows must report an estimated size; a long list should use it directly.
 */
import { Fragment, isValidElement, useImperativeHandle, useLayoutEffect, useRef, useState, type ComponentType, type ReactElement, type ReactNode, type Ref } from 'react'
import { useSafeAreaInsets as useScreenInsets } from 'nitro-ui-renderer'
import type { NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { ScrollView, type NativeScrollEvent, type ScrollViewHandle, type ScrollViewProps } from './ScrollView'
import { noteUnsupported } from './unsupported'
import { View } from './View'

type Slot = ComponentType<unknown> | ReactElement | null | undefined

function renderSlot(slot: Slot): ReactNode {
  if (slot === null || slot === undefined) return null
  if (isValidElement(slot)) return slot
  const Component = slot as ComponentType<unknown>
  return <Component />
}

export interface ViewToken<Item> {
  item: Item
  key: string
  index: number | null
  isViewable: boolean
}

export interface FlatListHandle extends ScrollViewHandle {
  scrollToIndex(params: { index: number; animated?: boolean | null; viewOffset?: number; viewPosition?: number }): void
  scrollToOffset(params: { offset: number; animated?: boolean | null }): void
  scrollToItem(params: { item: unknown; animated?: boolean | null }): void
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
  /**
   * Reports the row under the middle of the list. It needs to know where rows
   * are, so it works with `getItemLayout` or in a horizontal list of pages.
   */
  onViewableItemsChanged?: ((info: { viewableItems: ViewToken<Item>[]; changed: ViewToken<Item>[] }) => void) | null
  numColumns?: number
  columnWrapperStyle?: unknown
  inverted?: boolean | null
  ref?: Ref<FlatListHandle>
}

const separators = { highlight() {}, unhighlight() {}, updateProps() {} }

/** React Native lays a horizontal list's cells out as rows, so a `flex: 1` row fills the cell's width. */
const HORIZONTAL_CELL = { flexDirection: 'row' as const }

/**
 * An inverted list, as React Native draws one: the scroll view is mirrored along its axis and so is
 * each cell, which puts the first row at the far end the right way up and makes a drag scroll with the finger.
 */
const MIRRORED_ROWS = { transform: [{ scaleY: -1 }] }
const MIRRORED_COLUMNS = { transform: [{ scaleX: -1 }] }

function keyOf<Item>(item: Item, index: number, keyExtractor: ((item: Item, index: number) => string) | undefined): string {
  if (keyExtractor !== undefined) return keyExtractor(item, index)
  const keyed = item as { key?: unknown; id?: unknown } | null
  if (keyed !== null && typeof keyed === 'object') {
    if (keyed.key !== undefined) return String(keyed.key)
    if (keyed.id !== undefined) return String(keyed.id)
  }
  return String(index)
}

const FILLS = { flex: 1 }
const LIST_FRAME = { flexGrow: 1, flexShrink: 1, overflow: 'hidden' as const }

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

export function FlatList<Item>(props: FlatListProps<Item>) {
  const {
    data, renderItem, keyExtractor, ItemSeparatorComponent, ListHeaderComponent, ListFooterComponent,
    ListEmptyComponent, ListHeaderComponentStyle, ListFooterComponentStyle, numColumns, columnWrapperStyle,
    inverted, CellRendererComponent, getItemLayout, onViewableItemsChanged, ref, ...scroll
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

  // Viewability follows the scroll position, so those lists listen to it.
  const tracking = onViewableItemsChanged !== undefined && onViewableItemsChanged !== null
  // `ScrollViewProps` takes any prop by name, which leaves the rest object's members untyped.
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

  const header = renderSlot(ListHeaderComponent)
  const footer = renderSlot(ListFooterComponent)
  const list = (
    <ScrollView {...scroll} {...tracked} style={mirror === undefined ? scroll.style : [FILLS, mirror]} __noEdgeEffects={mirror !== undefined} ref={scroller}>
      {header === null ? null : ListHeaderComponentStyle === undefined && mirror === undefined ? header : <View style={[ListHeaderComponentStyle, mirror]}>{header}</View>}
      {items.length === 0 ? (mirror === undefined ? renderSlot(ListEmptyComponent) : <View style={mirror}>{renderSlot(ListEmptyComponent)}</View>) : rows}
      {footer === null ? null : ListFooterComponentStyle === undefined && mirror === undefined ? footer : <View style={[ListFooterComponentStyle, mirror]}>{footer}</View>}
    </ScrollView>
  )
  return mirror === undefined ? list : <BelowBars style={scroll.style}>{list}</BelowBars>
}

export interface SectionBase<Item> {
  data: readonly Item[]
  key?: string
  [field: string]: unknown
}

export interface SectionListProps<Item, Section extends SectionBase<Item>> extends Omit<ScrollViewProps, 'children'> {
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
  stickySectionHeadersEnabled?: boolean
}

export function SectionList<Item, Section extends SectionBase<Item>>(props: SectionListProps<Item, Section>) {
  const {
    sections, renderItem, renderSectionHeader, renderSectionFooter, keyExtractor, ItemSeparatorComponent,
    SectionSeparatorComponent, ListHeaderComponent, ListFooterComponent, ListEmptyComponent,
    stickySectionHeadersEnabled, ...scroll
  } = props
  const Separator = ItemSeparatorComponent ?? undefined
  return (
    <ScrollView {...scroll}>
      {renderSlot(ListHeaderComponent)}
      {sections.length === 0 ? renderSlot(ListEmptyComponent) : sections.map((section, sectionIndex) => (
        <Fragment key={section.key ?? String(sectionIndex)}>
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
      {renderSlot(ListFooterComponent)}
    </ScrollView>
  )
}

export const VirtualizedList = FlatList

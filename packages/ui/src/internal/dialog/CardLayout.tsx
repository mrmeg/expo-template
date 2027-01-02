import * as React from "react";
import { Platform, ScrollView, StyleSheet, View, type ViewProps, type ViewStyle } from "react-native";
import { scrollsAsOne, type CardHeights } from "./fit";
import { flattenChildren, type PartOf } from "./parts";

/** Of the style an app gives `Content`, what lays out the children and not the card. */
const LAYOUT_KEYS = [
  "padding", "paddingHorizontal", "paddingVertical", "paddingTop", "paddingBottom",
  "paddingLeft", "paddingRight", "paddingStart", "paddingEnd",
  "gap", "rowGap", "columnGap", "alignItems", "justifyContent",
] as const satisfies readonly (keyof ViewStyle)[];

/** The card's style, and the style of the column of children in it. */
export function splitCardStyle(style: ViewStyle): { card: ViewStyle; column: ViewStyle } {
  const card: Record<string, unknown> = { ...style };
  const column: Record<string, unknown> = {};
  for (const key of LAYOUT_KEYS) {
    if (style[key] === undefined) continue;
    column[key] = style[key];
    delete card[key];
  }
  return { card: card as ViewStyle, column: column as ViewStyle };
}

type Props = { style?: unknown; asChild?: boolean; children?: React.ReactNode } & Record<string, unknown>;

function styleOf({ style }: Props): ViewStyle {
  return (typeof style === "function" ? undefined : StyleSheet.flatten(style as ViewStyle)) ?? {};
}

/** A list or a `ScrollView` that scrolls up and down, at any depth the JSX given to the card shows. */
function bringsScroller(node: React.ReactNode): boolean {
  if (!React.isValidElement<Props>(node)) return false;
  const { props, type } = node;
  // Other libraries' scrollers and lists take React Native's props.
  if (type === ScrollView || "contentContainerStyle" in props || "renderItem" in props || props.scroll === true) {
    return props.horizontal !== true;
  }
  return typeof props.children !== "function" && React.Children.toArray(props.children).some(bringsScroller);
}

/** Whether the app gave the card a height to fill. */
const hasHeight = ({ height, minHeight }: ViewStyle) => height !== undefined || (minHeight !== undefined && minHeight !== 0);

/**
 * Whether the app lays the card out by itself, so the kit adds no scroller. In
 * another scroller a list would get all the height it asks for and never scroll.
 */
export function laysItselfOut(children: React.ReactNode, style: ViewStyle): boolean {
  if (style.flexDirection !== undefined && style.flexDirection !== "column") return true;
  return flattenChildren(children).some(bringsScroller);
}

/**
 * A child the app places against the card's top or bottom, as a close button in
 * a corner. An `asChild` piece takes its child's style. One without either (a
 * title only a screen reader meets) stays where it was written.
 */
function isPlaced(node: React.ReactNode): boolean {
  if (!React.isValidElement<Props>(node)) return false;
  const { position, top, bottom, inset, insetBlock } = styleOf(node.props);
  if (position === "absolute" && [top, bottom, inset, insetBlock].some((edge) => edge !== undefined)) return true;
  return node.props.asChild === true && isPlaced(node.props.children);
}

/** A placed child written first is met first, by Tab and a screen reader too, but must lie over the scroller after it. */
function raise(node: React.ReactNode): React.ReactNode {
  if (!React.isValidElement<Props>(node)) return node;
  const { asChild, children, style } = node.props;
  if (asChild) return React.cloneElement(node, undefined, raise(children));
  return typeof style === "function" ? node : React.cloneElement(node, { style: { zIndex: 1, ...styleOf(node.props) } });
}

/** What stays above the part that scrolls, that part, and what stays below it. */
interface Split {
  above: React.ReactNode[];
  region: React.ReactNode[];
  below: React.ReactNode[];
}

/** A header that is a title and more under it: the title can stay while the rest scrolls. */
function splitHeader(header: React.ReactNode, partOf: PartOf): Split | null {
  if (!React.isValidElement<Props>(header) || partOf(header) !== "header") return null;
  // A row, such as a title and a button beside it, stays one.
  if ((styleOf(header.props).flexDirection ?? "column") !== "column") return null;
  const [title, ...rest] = flattenChildren(header.props.children);
  return partOf(title) === "title" && rest.length > 0 ? { above: [title], region: rest, below: [] } : null;
}

/**
 * What becomes of the card's children, chosen from those it opens with and kept:
 * another choice would mount the header's anew.
 * - `whole`: nothing stays, for a card with a height of its own, which spreads
 *   its children or has one that fills it.
 * - `splitHeader`: an alert, with nothing between the header and the buttons. Its
 *   title stays and its text scrolls.
 * - `scrollHeader`: the same with a header that cannot be split.
 * - `keepHeader`: the header or title stays.
 */
type Plan = "whole" | "splitHeader" | "scrollHeader" | "keepHeader";

const startOf = (child: React.ReactNode, partOf: PartOf) => {
  const part = partOf(child);
  return part === "header" || part === "title" ? part : undefined;
};

function planFor(children: React.ReactNode[], card: ViewStyle, partOf: PartOf): Plan {
  if (hasHeight(card)) return "whole";
  const body = children.slice(startOf(children[0], partOf) ? 1 : 0);
  if (body.some((child) => partOf(child) !== "footer") || partOf(children[0]) !== "header") return "keepHeader";
  if (splitHeader(children[0], partOf)) return "splitHeader";
  // Only a title: what it belongs to may still be loading.
  const header = flattenChildren((children[0] as React.ReactElement<Props>).props.children);
  return header.length === 1 && partOf(header[0]) === "title" ? "keepHeader" : "scrollHeader";
}

function splitCard(region: React.ReactNode[], plan: Plan, partOf: PartOf): Split & { header: Split | null } {
  if (plan === "whole") return { above: region, region: [], below: [], header: null };
  // What follows the buttons (an error, say) stays with them: it can come and go.
  const footer = region.findLastIndex((child) => partOf(child) === "footer");
  const below = footer < 0 ? [] : region.splice(footer);
  const above = startOf(region[0], partOf) && plan !== "scrollHeader" ? region.splice(0, 1) : [];
  return { above, region, below, header: plan === "splitHeader" ? splitHeader(above[0], partOf) : null };
}

/** The heights of a part that scrolls. */
type Heights = Pick<CardHeights, "region" | "content">;

const NOT_LAID_OUT: Heights = { region: 0, content: 0 };
/** Apart, because one that has not changed is not reported again when the other goes. */
const NONE = { column: 0, header: NOT_LAID_OUT, body: NOT_LAID_OUT };

interface RegionProps {
  /** The card scrolls as a whole, so this part does not. */
  still: boolean;
  /** Everything fits. */
  fits: boolean;
  /** The part below has since come up, and scrolls in place of this one. */
  passive?: boolean;
  heights: Heights;
  onHeights: (heights: Partial<Heights>) => void;
}

/** Set for a header whose title stays while the rest of it scrolls. */
const HeaderRegionContext = React.createContext<(RegionProps & { split: Split }) | null>(null);

const number = (value: unknown): number => (typeof value === "number" ? value : 0);

/** iOS: shows the scroll indicator once when there is more to see. Text cut between two lines looks complete. */
function useFlash(hasMore: boolean) {
  const ref = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  React.useEffect(() => {
    if (Platform.OS === "ios" && hasMore) ref.current?.flashScrollIndicators();
  }, [hasMore]);
  return ref;
}

/** The part that scrolls. It reaches the card's edges, so a focus ring or a shadow is not cut off. */
function Region({ still, fits, passive, heights, onHeights, column, children }: RegionProps & { column: ViewStyle; children: React.ReactNode }) {
  const ref = useFlash(!still && !passive && heights.content > heights.region + 1);
  const left = number(column.paddingLeft ?? column.paddingStart ?? column.paddingHorizontal ?? column.padding);
  const right = number(column.paddingRight ?? column.paddingEnd ?? column.paddingHorizontal ?? column.padding);
  const gap = number(column.rowGap ?? column.gap);
  return (
    <ScrollView
      ref={ref}
      testID="dialog-scroll"
      style={[styles.scroll, styles.region, (fits || passive) && styles.fits, passive && styles.passive, { marginLeft: -left, marginRight: -right, marginVertical: -gap / 2 }]}
      contentContainerStyle={{
        paddingLeft: left,
        paddingRight: right,
        paddingVertical: gap / 2,
        gap,
        alignItems: column.alignItems,
      }}
      {...scrollProps(!still && !passive)}
      nestedScrollEnabled
      onLayout={(event) => onHeights({ region: event.nativeEvent.layout.height })}
      onContentSizeChange={(_width, height) => onHeights({ content: height })}
    >
      {children}
    </ScrollView>
  );
}

/** What both scrollers share. */
function scrollProps(enabled: boolean) {
  return {
    // As in `BottomSheet.Body`: a press on a button counts with the keyboard open,
    // and the dialog's own boundary puts the keyboard away.
    keyboardShouldPersistTaps: "always",
    alwaysBounceVertical: false,
    persistentScrollbar: true,
    // On the web it would also turn off pinch zoom. There nothing scrolls that fits.
    ...(Platform.OS === "web" ? null : { scrollEnabled: enabled }),
  } as const;
}

/**
 * The children of a dialog's card. While they fit they are drawn as a plain
 * column. When they do not, the part between the title and the buttons scrolls;
 * when those two alone leave it too little room, the card scrolls as a whole.
 *
 * The same views are there in every case, with only their styles changing: the
 * keyboard changes what fits, and a field that was remounted would lose it.
 */
export function CardLayout({
  card: cardStyle,
  column,
  available,
  partOf,
  children,
}: {
  card: ViewStyle;
  column: ViewStyle;
  available: number;
  partOf: PartOf;
  children: React.ReactNode;
}) {
  const flat = flattenChildren(children);
  // A child placed against the card's edges neither scrolls nor takes room.
  const firstInFlow = flat.findIndex((child) => !isPlaced(child));
  const placedFirst = flat.slice(0, Math.max(0, firstInFlow)).map(raise);
  const placedLater = flat.slice(Math.max(0, firstInFlow)).filter(isPlaced);
  const inFlow = flat.filter((child) => !isPlaced(child));
  const [plan] = React.useState(() => planFor(inFlow, cardStyle, partOf));
  const { above, region, below, header } = splitCard(inFlow, plan, partOf);
  const [all, setAll] = React.useState(NONE);
  const seen = React.useRef(NONE);
  const heights = { column: all.column, ...(header && region.length === 0 ? all.header : all.body) };
  const frame = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => cancelAnimationFrame(frame.current ?? 0), []);

  // The three heights arrive one by one. Read them a frame later, together: two
  // from different layouts would give a wrong answer, and that a new layout.
  const report = (part: "column" | "header" | "body", next: Partial<Heights> & { column?: number }) => {
    const { current } = seen;
    seen.current = part === "column" ? { ...current, ...next } : { ...current, [part]: { ...current[part], ...next } };
    cancelAnimationFrame(frame.current ?? 0);
    frame.current = requestAnimationFrame(() => setAll(seen.current));
  };
  const hasRegion = region.length > 0 || header !== null;
  // What a percentage comes to is not known here, so then the card scrolls as one.
  const sizedByParent = [cardStyle.maxHeight, cardStyle.height].some((height) => typeof height === "string");
  const whole = !hasRegion || sizedByParent || (heights.column > 0 && scrollsAsOne({ available, ...heights }));
  const ref = useFlash(whole && heights.column > available + 1);
  const fits =
    !sizedByParent && heights.column > 0 && heights.column <= available + 1 && heights.content <= heights.region + 1;
  const fill = hasHeight(cardStyle) && styles.fill;
  const regionProps = { still: whole, fits, heights };

  const card = (
    <ScrollView
      ref={ref}
      testID="dialog-card-scroll"
      style={[styles.scroll, { borderRadius: cardStyle.borderRadius }, fits && styles.fits, fill]}
      contentContainerStyle={[column, fill, whole ? null : { maxHeight: available }]}
      {...scrollProps(whole)}
      onContentSizeChange={(_width, height) => report("column", { column: height })}
    >
      <HeaderRegionContext value={header && { ...regionProps, onHeights: (next: Partial<Heights>) => report("header", next), passive: region.length > 0, split: header }}>{above}</HeaderRegionContext>
      {region.length > 0 && (
        <Region key="region" {...regionProps} onHeights={(next) => report("body", next)} column={column}>
          {region}
        </Region>
      )}
      {below}
    </ScrollView>
  );
  return (
    <>
      {placedFirst}
      {card}
      {placedLater}
    </>
  );
}

/** The row of a dialog's title and description, which can keep the one and scroll the other. */
export function HeaderLayout({ style, children, ...props }: ViewProps) {
  const split = React.use(HeaderRegionContext);
  const flat = StyleSheet.flatten(style) ?? {};
  if (!split) {
    return (
      <View style={flat} {...props}>
        {children}
      </View>
    );
  }
  const { split: parts, ...regionProps } = split;
  return (
    <View style={[regionProps.passive ? null : styles.header, flat]} {...props}>
      {/* A dialog in this header has a header of its own. */}
      <HeaderRegionContext value={null}>
        {parts.above}
        <Region {...regionProps} column={{ gap: flat.rowGap ?? flat.gap, alignItems: flat.alignItems }}>
          {parts.region}
        </Region>
      </HeaderRegionContext>
    </View>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  // A ScrollView grows and shrinks by default on the web and on phones alike.
  scroll: { flexGrow: 0, flexShrink: 1 },
  region: { alignSelf: "stretch" },
  // A scroller cuts off what hangs over its edge, a plain card does not. On the
  // web the ScrollView sets each axis, which wins over `overflow`.
  fits: Platform.OS === "web" ? ({ overflowX: "visible", overflowY: "visible" } as ViewStyle) : { overflow: "visible" },
  // To the bottom of a card with a height of its own.
  fill: { flexGrow: 1 },
  header: { flexShrink: 1 },
  passive: { flexShrink: 0 },
});

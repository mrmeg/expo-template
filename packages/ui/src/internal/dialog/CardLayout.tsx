import * as React from "react";
import { Platform, ScrollView, StyleSheet, View, type ViewProps, type ViewStyle } from "react-native";
import { scrollsAsOne, type CardHeights } from "./fit";
import { flattenChildren, partOf } from "./parts";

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

/**
 * A child that gives way by itself: a list, a `ScrollView`, or one whose style
 * lets it shrink or fill. Inside another scroller it would get all the height it
 * asks for and never scroll, and the app's own buttons below it would move off.
 */
function givesWay(node: React.ReactNode): boolean {
  if (!React.isValidElement<Record<string, unknown>>(node)) return false;
  const { props, type } = node;
  if (type === ScrollView || "renderItem" in props || props.scroll === true) return true;
  const style = (typeof props.style === "function" ? undefined : StyleSheet.flatten(props.style as ViewStyle)) ?? {};
  return Number(style.flex ?? 0) > 0 || Number(style.flexShrink ?? 0) > 0;
}

/** A child the app places by hand, as a close button in a corner. An `asChild` piece takes its child's style. */
function isPlaced(node: React.ReactNode): boolean {
  if (!React.isValidElement<{ style?: unknown; asChild?: boolean; children?: React.ReactNode }>(node)) return false;
  const { style, asChild, children } = node.props;
  if (typeof style !== "function" && StyleSheet.flatten(style as ViewStyle)?.position === "absolute") return true;
  return asChild === true && isPlaced(children);
}

/** Whether the app lays the card out by itself, so the kit adds no scroller. */
export function laysItselfOut(children: React.ReactNode, style: ViewStyle): boolean {
  return (
    (style.flexDirection !== undefined && style.flexDirection !== "column") ||
    flattenChildren(children).some(givesWay)
  );
}

/** What stays above the part that scrolls, that part, and what stays below it. */
interface Split {
  above: React.ReactNode[];
  region: React.ReactNode[];
  below: React.ReactNode[];
}

/** A header that is a title and more under it: the title can stay while the rest scrolls. */
function splitHeader(header: React.ReactNode): Split | null {
  if (partOf(header) !== "header") return null;
  const [title, ...rest] = flattenChildren((header as React.ReactElement<ViewProps>).props.children);
  return partOf(title) === "title" && rest.length > 0 ? { above: [title], region: rest, below: [] } : null;
}

function splitCard(region: React.ReactNode[]): Split & { header: Split | null } {
  const below = partOf(region.at(-1)) === "footer" ? region.splice(-1) : [];
  let count = partOf(region[0]) === "header" ? 1 : 0;
  while (count === 0 && partOf(region[0]) === "title" && partOf(region[count]) !== undefined) count += 1;
  const above = region.splice(0, count);
  if (region.length > 0 || above.length === 0) return { above, region, below, header: null };
  // An alert: nothing between the header and the buttons. Its text is what scrolls.
  const header = splitHeader(above[0]);
  if (header) return { above, region, below, header };
  return partOf(above[0]) === "header"
    ? { above: [], region: above, below, header: null }
    : { above: above.slice(0, 1), region: above.slice(1), below, header: null };
}

type Heights = Omit<CardHeights, "available">;

const NOT_LAID_OUT: Heights = { column: 0, region: 0, content: 0 };

interface RegionProps {
  /** The card scrolls as a whole, so this part does not. */
  still: boolean;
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
function Region({ still, heights, onHeights, column, children }: RegionProps & { column: ViewStyle; children: React.ReactNode }) {
  const ref = useFlash(!still && heights.content > heights.region + 1);
  const left = number(column.paddingLeft ?? column.paddingStart ?? column.paddingHorizontal ?? column.padding);
  const right = number(column.paddingRight ?? column.paddingEnd ?? column.paddingHorizontal ?? column.padding);
  const gap = number(column.rowGap ?? column.gap);
  return (
    <ScrollView
      ref={ref}
      testID="dialog-scroll"
      style={[styles.scroll, styles.region, { marginLeft: -left, marginRight: -right, marginVertical: -gap / 2 }]}
      contentContainerStyle={{
        paddingLeft: left,
        paddingRight: right,
        paddingVertical: gap / 2,
        gap,
        alignItems: column.alignItems,
      }}
      {...scrollProps(!still)}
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
  children,
}: {
  card: ViewStyle;
  column: ViewStyle;
  available: number;
  children: React.ReactNode;
}) {
  const flat = flattenChildren(children);
  // A child placed against the card's edges neither scrolls nor takes room.
  const placed = flat.filter(isPlaced);
  const { above, region, below, header } = splitCard(flat.filter((child) => !isPlaced(child)));
  const [heights, setHeights] = React.useState(NOT_LAID_OUT);
  const seen = React.useRef(NOT_LAID_OUT);
  const frame = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => cancelAnimationFrame(frame.current ?? 0), []);

  // The three heights arrive one by one. Read them a frame later, together: two
  // from different layouts would give a wrong answer, and that a new layout.
  const onHeights = (next: Partial<typeof heights>) => {
    seen.current = { ...seen.current, ...next };
    cancelAnimationFrame(frame.current ?? 0);
    frame.current = requestAnimationFrame(() => setHeights(seen.current));
  };
  const hasRegion = region.length > 0 || header !== null;
  // What a percentage comes to is not known here, so then the card scrolls as one.
  const sizedByParent = [cardStyle.maxHeight, cardStyle.height].some((height) => typeof height === "string");
  const whole = !hasRegion || sizedByParent || (heights.column > 0 && scrollsAsOne({ available, ...heights }));
  const ref = useFlash(whole && heights.column > available + 1);
  const regionProps: RegionProps = { still: whole, heights, onHeights };

  const card = (
    <ScrollView
      ref={ref}
      testID="dialog-card-scroll"
      style={[styles.scroll, { borderRadius: cardStyle.borderRadius }]}
      contentContainerStyle={[column, whole ? null : { maxHeight: available }]}
      {...scrollProps(whole)}
      onContentSizeChange={(_width, height) => onHeights({ column: height })}
    >
      <HeaderRegionContext value={header && { ...regionProps, split: header }}>{above}</HeaderRegionContext>
      {region.length > 0 && (
        <Region key="region" {...regionProps} column={column}>
          {region}
        </Region>
      )}
      {below}
    </ScrollView>
  );
  return (
    <>
      {card}
      {placed}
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
    <View style={[styles.header, flat]} {...props}>
      {parts.above}
      <Region {...regionProps} column={{ gap: flat.rowGap ?? flat.gap, alignItems: flat.alignItems }}>
        {parts.region}
      </Region>
    </View>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  // A ScrollView grows and shrinks by default on the web and on phones alike.
  scroll: { flexGrow: 0, flexShrink: 1 },
  region: { alignSelf: "stretch" },
  header: { flexShrink: 1 },
});

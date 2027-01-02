import * as React from "react";
import { StyleSheet, useWindowDimensions, View, type ViewProps, type ViewStyle } from "react-native";
import { ButtonStackContext } from "../../lib/buttonStack";
import { composeRefs } from "../../lib/composeRefs";
import { spacing } from "../../constants/spacing";
import { rowWidths, type MeasuredNode } from "./fit";
import { flattenChildren, type PartOf } from "./parts";

/** The words in a button, to measure the row again when they change. */
function wordsOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(wordsOf).join("|");
  if (!React.isValidElement<{ text?: string; tx?: string; children?: React.ReactNode }>(node)) return "";
  const { text, tx, children } = node.props;
  return `${text ?? ""}${tx ?? ""}${typeof children === "function" ? "" : wordsOf(children)}`;
}

/**
 * The buttons from the top down, as a system alert stacks them: the one that
 * confirms, which ends the row, first, and an `AlertDialog.Cancel` last.
 */
function stackOrder(children: React.ReactNode[], partOf: PartOf): React.ReactNode[] {
  const reversed = [...children].reverse();
  const rank = (child: React.ReactNode) => {
    const part = partOf(child);
    return part === "action" ? 0 : part === "cancel" ? 2 : 1;
  };
  return reversed.sort((a, b) => rank(a) - rank(b));
}

const number = (value: unknown): number => (typeof value === "number" ? value : 0);

function horizontalPadding(style: ViewStyle): number {
  const both = style.paddingHorizontal ?? style.padding;
  return number(style.paddingLeft ?? style.paddingStart ?? both) + number(style.paddingRight ?? style.paddingEnd ?? both);
}

/**
 * Buttons as a row, or as a column of full-width buttons when the row is wider
 * than its parent: a dialog's footer, and `ButtonRow`. With `partOf`, a dialog's,
 * the column starts with the button that confirms; they are moved in the tree and
 * not only on screen, so a screen reader and Tab meet them in the order drawn.
 */
export function FooterLayout({
  partOf,
  children,
  style,
  onLayout,
  ref: forwardedRef,
  ...props
}: ViewProps & { partOf?: PartOf; ref?: React.Ref<React.ComponentRef<typeof View>> }) {
  const row = StyleSheet.flatten([styles.row, style]) as ViewStyle;
  const buttons = flattenChildren(children);
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const ref = React.useRef<React.ComponentRef<typeof View>>(null);
  const composedRef = React.useMemo(() => composeRefs(ref, forwardedRef), [forwardedRef]);
  // What the row needs was measured for these words at this text size, in this window.
  const measuredFor = `${fontScale} ${windowWidth} ${wordsOf(buttons)}`;
  // Widths are read in whole pixels, so each button can be half a pixel off.
  const slack = Math.max(1, buttons.length / 2);
  const [needed, setNeeded] = React.useState({ width: 0, measuredFor: "" });
  const [available, setAvailable] = React.useState(0);
  // An app that lays its footer out in its own way keeps it.
  const canStack = row.flexDirection === "row" && (row.flexWrap ?? "nowrap") === "nowrap" && buttons.length > 1;
  const stacked = canStack && needed.measuredFor === measuredFor && needed.width > available + slack;

  const measure = () => {
    if (!canStack) return;
    const widths = rowWidths(ref.current as MeasuredNode | null, number(row.columnGap ?? row.gap), horizontalPadding(row));
    if (!widths) return;
    setAvailable(widths.available);
    // In the column each button is as wide as the card, which says nothing about the row.
    if (!stacked && widths.needed > widths.available + slack) setNeeded({ width: widths.needed, measuredFor });
  };
  // Before the frame is drawn, so the row that does not fit is never seen.
  React.useLayoutEffect(measure);

  return (
    <View
      ref={composedRef}
      {...props}
      style={stacked ? [row, styles.column] : row}
      onLayout={(event) => {
        measure();
        onLayout?.(event);
      }}
    >
      <ButtonStackContext value={stacked}>{stacked && partOf ? stackOrder(buttons, partOf) : buttons}</ButtonStackContext>
    </View>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  // Native: in a parent that centers it, a row grows as wide as its buttons and past the parent, and would seem to fit.
  row: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm, maxWidth: "100%" },
  // As wide as the parent whatever its `alignItems`, or under `center` the column would not see that there is
  // room again. (A parent that is itself as wide as the column still hides it until the window or the words change.)
  column: { flexDirection: "column", alignItems: "stretch", alignSelf: "stretch", justifyContent: "flex-start" },
});

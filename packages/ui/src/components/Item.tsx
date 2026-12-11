import React, { Children, createContext, isValidElement, use, useId } from "react";
import {
  View,
  Pressable,
  StyleSheet,
  Platform,
  Animated,
  StyleProp,
  ViewStyle,
  useWindowDimensions,
  type PressableProps,
} from "react-native";
import { StyledText, CaptionText, EyebrowText, type TextProps } from "./StyledText";
import { useHydrated } from "../hooks/useHydrated";
import { Icon, type IconName, type ThemeColorName } from "./Icon";
import { useTheme } from "../hooks/useTheme";
import { useScalePress } from "../hooks/useScalePress";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";

// Default ItemMedia footprint (see ItemMedia's `size` prop).
const DEFAULT_MEDIA_SIZE = 40;

/**
 * Above this system font scale a row lets its trailing content drop under the
 * title. 1.35 is iOS's largest standard text size; every accessibility size
 * (and Android's 1.5 and up) is past it. The web reports no font scale.
 */
const LARGE_TEXT_SCALE = 1.35;

/**
 * True inside a row drawn at an accessibility text size, where the row wraps:
 * the title keeps at least half the row, and trailing content that cannot fit
 * beside it (a value, a badge) moves to its own line under the title, as iOS
 * lays out its own value rows. A chevron or a switch still fits and stays put.
 */
const ItemWrapContext = createContext(false);

/**
 * What an `ItemGroup` tells each row it wraps: whether to draw the hairline
 * under itself. `null` outside a group, where the row's own `separator` prop
 * decides.
 */
interface ItemGroupRow {
  separator: boolean;
}

const ItemGroupRowContext = createContext<ItemGroupRow | null>(null);
const SEPARATED_ROW: ItemGroupRow = { separator: true };
const LAST_ROW: ItemGroupRow = { separator: false };

/**
 * What a row tells the controls inside it: the title's text when it is a plain
 * string (the accessible name on every platform), and — once ids can be
 * trusted — the id its `ItemTitle` renders under (`nativeID`), so a composed
 * title can still be linked with `aria-labelledby`.
 *
 * `titleId` is `undefined` during SSR and the hydration pass on web: `useId()`
 * values do not survive Expo Router's streamed hydration (see `useHydrated`),
 * so ids only appear in the first client render after it.
 */
export interface ItemLabel {
  titleId: string | undefined;
  title: string | undefined;
}

const ItemLabelContext = createContext<ItemLabel | null>(null);
/** True inside `ItemContent`, where the row's title lives. */
const ItemContentContext = createContext(false);

/**
 * The row's title, read synchronously from its element tree: the first
 * `ItemTitle` directly inside a direct `ItemContent`. `found` is false when
 * the row has no such title (a media-only or custom row), so controls in it
 * borrow nothing. `text` is the title when its children are strings (or
 * numbers); a composed title (`<ItemTitle>{name} <Badge/></ItemTitle>`) gives
 * `undefined` — web still links by id, native then needs an explicit label.
 */
function scanTitle(children: React.ReactNode): { found: boolean; text: string | undefined } {
  for (const child of Children.toArray(children)) {
    if (!isValidElement<{ children?: React.ReactNode }>(child)) continue;
    if (child.type === ItemContent) {
      for (const inner of Children.toArray(child.props.children)) {
        if (isValidElement<{ children?: React.ReactNode }>(inner) && inner.type === ItemTitle) {
          const parts = Children.toArray(inner.props.children);
          const plain = parts.length > 0 && parts.every((part) => typeof part === "string" || typeof part === "number");
          return { found: true, text: plain ? parts.join("") : undefined };
        }
      }
    }
  }
  return { found: false, text: undefined };
}

/**
 * The row label a control inside an `Item` can borrow, or `null` outside a
 * row. `Switch`, `Checkbox` and `Toggle` use it when they have no label of
 * their own: `aria-labelledby={titleId}` on web, `accessibilityLabel={title}`
 * on native. Apps composing their own controls can do the same.
 */
export function useItemLabel(): ItemLabel | null {
  return use(ItemLabelContext);
}

type OwnLabelProps = {
  accessibilityLabel?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  accessibilityLabelledBy?: string | string[];
};

/**
 * Accessibility props a control inside an `Item` should spread when it has no
 * label of its own — its own props always win, so this returns `{}` whenever
 * any label prop is set, or outside a row. A plain-text title becomes the
 * control's `accessibilityLabel` (`aria-label` on web) on every platform, in
 * the server HTML too. A composed title has no text to copy, so the control
 * points at the title's id instead — `aria-labelledby` on web,
 * `accessibilityLabelledBy` on Android — once that id exists (after hydration
 * on web; see `ItemLabel`).
 */
export function useItemControlLabel(own: OwnLabelProps): OwnLabelProps {
  const label = use(ItemLabelContext);
  if (
    !label ||
    own.accessibilityLabel !== undefined ||
    own["aria-label"] !== undefined ||
    own["aria-labelledby"] !== undefined ||
    own.accessibilityLabelledBy !== undefined
  ) {
    return {};
  }
  if (label.title !== undefined) return { accessibilityLabel: label.title };
  if (label.titleId === undefined) return {};
  return Platform.OS === "web" ? { "aria-labelledby": label.titleId } : { accessibilityLabelledBy: label.titleId };
}

/**
 * Where a row's hairline starts: under the title when the row leads with an
 * `ItemMedia` (row padding + media + gap, so a custom `size` lines up too),
 * otherwise at the row padding.
 */
function separatorInset(children: React.ReactNode): number {
  for (const child of Children.toArray(children)) {
    if (isValidElement<ItemMediaProps>(child) && child.type === ItemMedia) {
      return spacing.rowPaddingX + (child.props.size ?? DEFAULT_MEDIA_SIZE) + spacing.rowGap;
    }
  }
  return spacing.rowPaddingX;
}

export interface ItemProps {
  children?: React.ReactNode;
  /** Makes the row pressable with scale feedback (mirrors Card's pattern). */
  onPress?: () => void;
  /** Disables press handling when `onPress` is set. */
  disabled?: boolean;
  /**
   * Renders a hairline divider below the row, starting under the title (past
   * the `ItemMedia` slot when there is one). Inside an `ItemGroup` the group
   * sets this for every row but the last; pass `false` to drop one row's line.
   */
  separator?: boolean;
  /** Custom style override for the row. */
  style?: StyleProp<ViewStyle>;
  /**
   * What a screen reader announces for the row. Applies to a pressable row
   * (`onPress` set), which is one accessible element: the label replaces the
   * text read from its children. A static row is not an accessible element,
   * so this is ignored there and the controls inside stay reachable. Without
   * it the row reads its children.
   */
  accessibilityLabel?: string;
  /**
   * What pressing the row does, announced after the label. Pressable rows
   * only. Native-only: react-native-web drops it.
   */
  accessibilityHint?: string;
  /**
   * Custom actions for the screen reader's actions rotor (iOS) or actions menu
   * (Android); handle them in `onAccessibilityAction`. Pressable rows only.
   * Native-only: react-native-web drops them.
   */
  accessibilityActions?: PressableProps["accessibilityActions"];
  /** Called when the user picks one of `accessibilityActions`. Pressable rows only. */
  onAccessibilityAction?: PressableProps["onAccessibilityAction"];
  /**
   * Test id for the row. On a pressable row it is the `Pressable`; on a static
   * row it is the outermost `View` (the wrapper holding the row and its
   * hairline when `separator` shows, otherwise the row).
   */
  testID?: string;
  /**
   * Reaches the row's host view: the `Pressable` when `onPress` is set, else
   * the outermost `View`, as for `testID`. React 19 passes `ref` as a prop.
   */
  ref?: React.Ref<React.ComponentRef<typeof View>>;
}

/**
 * Item
 *
 * Grouped-list row container: compact row padding (`spacing.rowPaddingY` /
 * `spacing.rowPaddingX`) and gap, a 44pt min height on native (40 on web),
 * and an optional pressable scale interaction. Compose
 * with `ItemMedia`, `ItemContent` (+ `ItemTitle`/`ItemDescription`), and
 * `ItemActions`. Stack rows in an `ItemGroup`, which draws the separators;
 * the row's own padding is the screen's only horizontal inset, so don't wrap
 * rows in a padded or bordered container.
 *
 * A pressable row (`onPress` set) is one accessible button: give it an
 * `accessibilityLabel` (and a hint or custom actions) when what it reads from
 * its children is not enough. `testID` and `ref` reach the row on both kinds.
 *
 * @example
 * ```tsx
 * <ItemGroup title="Account">
 *   <Item onPress={() => router.push("/settings/notifications")}>
 *     <ItemContent>
 *       <ItemTitle>Notifications</ItemTitle>
 *       <ItemDescription>Push, email, and SMS alerts</ItemDescription>
 *     </ItemContent>
 *     <ItemActions>
 *       <Icon name="chevron-right" size={18} color="mutedForeground" />
 *     </ItemActions>
 *   </Item>
 * </ItemGroup>
 *
 * <Item
 *   onPress={() => openContact(id)}
 *   accessibilityLabel="Ada Lovelace, Acme"
 *   accessibilityHint="Opens the contact"
 *   testID="contact-row"
 * >
 *   <ItemContent>
 *     <ItemTitle>Ada Lovelace</ItemTitle>
 *     <ItemDescription>Acme</ItemDescription>
 *   </ItemContent>
 * </Item>
 * ```
 */
export function Item({
  children,
  onPress,
  disabled,
  separator,
  style,
  accessibilityLabel,
  accessibilityHint,
  accessibilityActions,
  onAccessibilityAction,
  testID,
  ref,
}: ItemProps) {
  const { theme, getFocusRingStyle } = useTheme();
  const groupRow = use(ItemGroupRowContext);
  const showSeparator = separator ?? groupRow?.separator ?? false;
  const reactId = useId();
  const hydrated = useHydrated();
  const { found: hasTitle, text: title } = scanTitle(children);
  // Ids only after hydration on web (see ItemLabel); native has no hydration.
  const titleId = Platform.OS !== "web" || hydrated ? reactId : undefined;
  const label = React.useMemo<ItemLabel | null>(
    () => (hasTitle ? { titleId, title } : null),
    [hasTitle, titleId, title],
  );
  const { animatedStyle, pressHandlers } = useScalePress({
    disabled: !onPress || !!disabled,
    scaleTo: 0.98,
  });
  const focus = useFocusVisible();
  const { fontScale } = useWindowDimensions();
  const wrap = Platform.OS !== "web" && fontScale > LARGE_TEXT_SCALE;

  // A pressable row hands `testID` and `ref` to its Pressable. A static row puts
  // them on its outermost View — the wrapper when the separator shows, else the
  // row — and sets no accessibility props, so it stays out of the a11y tree.
  const outerProps = onPress ? undefined : { ref, testID };

  const row = (
    <View {...(showSeparator ? undefined : outerProps)} style={[styles.row, wrap && styles.rowWrap, style]}>
      <ItemWrapContext.Provider value={wrap}>
        <ItemLabelContext.Provider value={label}>{children}</ItemLabelContext.Provider>
      </ItemWrapContext.Provider>
    </View>
  );

  const content = showSeparator ? (
    <View {...outerProps}>
      {row}
      <View
        style={[
          styles.separator,
          { marginLeft: separatorInset(children), backgroundColor: theme.colors.border },
        ]}
      />
    </View>
  ) : (
    row
  );

  if (onPress) {
    return (
      <Pressable
        ref={ref}
        testID={testID}
        onPress={onPress}
        disabled={disabled}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!disabled }}
        {...pressHandlers}
        onFocus={focus.onFocus}
        onBlur={focus.onBlur}
        style={({ pressed }) => [
          { borderRadius: spacing.radiusSm },
          Platform.OS === "web" && { cursor: "pointer" as const, outlineStyle: "none" as any },
          pressed && { opacity: interaction.pressedOpacity },
          focus.focused && !disabled && getFocusRingStyle(),
        ]}
      >
        <Animated.View style={animatedStyle}>
          {content}
        </Animated.View>
      </Pressable>
    );
  }

  return content;
}

export interface ItemGroupProps {
  /**
   * Section label above the rows: an eyebrow in the muted color (sentence
   * case by default, uppercase under the `eyebrow` treatment), announced as a
   * header.
   */
  title?: string;
  /** Supporting copy under the title. */
  description?: string;
  /** Helper text under the rows, e.g. what the settings above it do. */
  footer?: string;
  /**
   * The rows: `Item`s, or components that render one. Each direct child is
   * one row; the group draws the hairline under every row but the last.
   */
  children?: React.ReactNode;
  /** Style override for the group container (outer margins, width). */
  style?: StyleProp<ViewStyle>;
  /** Test id for the group container. */
  testID?: string;
}

/**
 * ItemGroup
 *
 * A flat grouped list: an optional eyebrow title and description, full-width
 * `Item` rows separated by inset hairlines, and optional footer text. No
 * border, radius, shadow, or fill: the header and footer sit on the row
 * padding (`spacing.rowPaddingX`), so the group needs no horizontal padding
 * from its parent. Space groups apart with `spacing.sectionSpacing`.
 *
 * @example
 * ```tsx
 * <ItemGroup title="Account" footer="Signed in as jane@example.com">
 *   <Item onPress={openProfile}>
 *     <ItemContent>
 *       <ItemTitle>Edit profile</ItemTitle>
 *     </ItemContent>
 *     <ItemActions>
 *       <Icon name="chevron-right" size={18} color="mutedForeground" />
 *     </ItemActions>
 *   </Item>
 *   <Item>
 *     <ItemContent>
 *       <ItemTitle>Notifications</ItemTitle>
 *     </ItemContent>
 *     <ItemActions>
 *       <Switch checked={enabled} onCheckedChange={setEnabled} />
 *     </ItemActions>
 *   </Item>
 * </ItemGroup>
 * ```
 */
export function ItemGroup({ title, description, footer, children, style, testID }: ItemGroupProps) {
  const { theme } = useTheme();
  const rows = Children.toArray(children);
  // react-native-web renders an unlevelled header as h1; level the title as h2
  // there. Native has no heading levels and takes the role alone. Read at render
  // time (not module load) so tests can flip `Platform.OS`.
  const headingLevel = Platform.OS === "web" ? { "aria-level": 2 } : undefined;

  return (
    <View style={style} testID={testID}>
      {(!!title || !!description) && (
        <View style={styles.groupHeader}>
          {!!title && (
            <EyebrowText
              accessibilityRole="header"
              {...headingLevel}
              style={{ color: theme.colors.mutedForeground }}
            >
              {title}
            </EyebrowText>
          )}
          {!!description && (
            <CaptionText style={{ color: theme.colors.textDim }}>{description}</CaptionText>
          )}
        </View>
      )}

      {rows.map((row, index) => (
        <ItemGroupRowContext.Provider
          key={isValidElement(row) && row.key != null ? row.key : index}
          value={index < rows.length - 1 ? SEPARATED_ROW : LAST_ROW}
        >
          {row}
        </ItemGroupRowContext.Provider>
      ))}

      {!!footer && (
        <View style={styles.groupFooter}>
          <CaptionText style={{ color: theme.colors.mutedForeground }}>{footer}</CaptionText>
        </View>
      )}
    </View>
  );
}

export interface ItemMediaProps {
  /** Square size of the media slot in pixels. @default 40 */
  size?: number;
  /** Icon to center in the slot. Ignored if `children` is provided. */
  icon?: IconName;
  /** Icon color — theme color name or literal. @default "mutedForeground" */
  iconColor?: string | ThemeColorName;
  /** Icon size in pixels. @default 20 */
  iconSize?: number;
  /**
   * Fills the slot with the muted rounded square behind the content. Off by
   * default, so an icon is a bare glyph. Turn it on only where the tile earns
   * its place: a thumbnail placeholder, or a ground for a status color.
   * @default false
   */
  tile?: boolean;
  /** Arbitrary content (e.g. an avatar image) rendered instead of the icon. */
  children?: React.ReactNode;
  /** Custom style override. */
  style?: StyleProp<ViewStyle>;
}

/**
 * ItemMedia
 *
 * Fixed-size leading slot for an `Item` row: a bare icon centered in the
 * slot, or arbitrary content (e.g. an avatar) via `children`. Pass `tile` for
 * the muted rounded square behind it. Add an icon only to a row whose icon
 * adds information; rows that differ by their text need none.
 */
export function ItemMedia({ size = DEFAULT_MEDIA_SIZE, icon, iconColor = "mutedForeground", iconSize = 20, tile = false, children, style }: ItemMediaProps) {
  const { theme } = useTheme();

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: spacing.radiusMd,
          ...(tile && { backgroundColor: theme.colors.muted }),
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {children ?? (!!icon && <Icon name={icon} size={iconSize} color={iconColor} decorative />)}
    </View>
  );
}

export interface ItemContentProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * ItemContent
 *
 * Flex-1 vertical stack for an `Item` row's title/description (or any other
 * content). Sits between `ItemMedia` and `ItemActions`. At an accessibility
 * text size it keeps at least half the row, so trailing content too wide to
 * sit beside it wraps under it instead of squeezing the title.
 */
export function ItemContent({ children, style }: ItemContentProps) {
  const wrap = use(ItemWrapContext);
  return (
    <View style={[styles.content, wrap && styles.contentWrap, style]}>
      <ItemContentContext.Provider value={true}>{children}</ItemContentContext.Provider>
    </View>
  );
}

/**
 * ItemTitle
 *
 * `Item` row title — label weight (medium) at body size.
 */
export function ItemTitle({ children, style, ...props }: TextProps) {
  // The row's title (the one inside ItemContent) carries the id the row hands
  // to its controls; titles used elsewhere (ItemMedia initials, a value in
  // ItemActions) render without it.
  const label = use(ItemLabelContext);
  const inContent = use(ItemContentContext);
  const nativeID = inContent ? label?.titleId : undefined;
  return (
    <StyledText size="body" fontWeight="medium" nativeID={nativeID} {...props} style={style}>
      {children}
    </StyledText>
  );
}

/**
 * ItemDescription
 *
 * `Item` row secondary line — caption size in the muted `textDim` color.
 */
export function ItemDescription({ children, style, ...props }: TextProps) {
  const { theme } = useTheme();

  return (
    <CaptionText {...props} style={[{ color: theme.colors.textDim }, style]}>
      {children}
    </CaptionText>
  );
}

export interface ItemActionsProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * ItemActions
 *
 * Trailing row for an `Item` — centers and gaps its children (a chevron
 * icon, a `Switch`, value text, etc.). At an accessibility text size, when it
 * does not fit beside the title it moves to its own line under it and may
 * shrink to the row's width (give long value text `flexShrink: 1` to wrap).
 */
export function ItemActions({ children, style }: ItemActionsProps) {
  const wrap = use(ItemWrapContext);
  return <View style={[styles.actions, wrap && styles.actionsWrap, style]}>{children}</View>;
}

const styles = /*#__PURE__*/ StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: Platform.select({ web: spacing.rowMinHeight, default: spacing.touchTarget }),
    paddingVertical: spacing.rowPaddingY,
    paddingHorizontal: spacing.rowPaddingX,
    gap: spacing.rowGap,
  },
  rowWrap: {
    flexWrap: "wrap",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    gap: spacing.xxs,
  },
  // Half the row is the title's floor: what does not fit in the other half
  // wraps to the next line, and the title then grows to the full width.
  contentWrap: {
    flexBasis: "50%",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  actionsWrap: {
    flexShrink: 1,
    flexWrap: "wrap",
    maxWidth: "100%",
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  groupHeader: {
    paddingHorizontal: spacing.rowPaddingX,
    paddingBottom: spacing.xs,
    gap: spacing.xxs,
  },
  groupFooter: {
    paddingHorizontal: spacing.rowPaddingX,
    paddingTop: spacing.xs,
  },
});

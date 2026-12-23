import React, { useState } from "react";
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientGlow, Glass, GlassBackdrop, GlassScene } from "@mrmeg/expo-ui/components/Glass";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { Image } from "@mrmeg/expo-ui/components/Image";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { SegmentedControl } from "@mrmeg/expo-ui/components/SegmentedControl";
import { StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { spacing, type GlassMaterial, type Theme } from "@mrmeg/expo-ui/constants";
import { useTheme, withAlpha } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { webSpacePress } from "@mrmeg/expo-ui/lib/webSpacePress";
import { notify } from "@mrmeg/expo-ui/state";
import { goBackOr } from "@/client/features/navigation/backBehavior";
import { ThemeToggle } from "@/client/showcase";
import { SHOWCASE_ROUTES } from "@/client/showcase/filters";
import { SKIES, SKY_INK_ON_FILL, type Sky } from "@/client/showcase/materialLabSkies";
import {
  NativeHeaderScrollView,
  OverscrollPinnedBackdrop,
} from "@/client/lib/navigation/nativeHeaderScroll";

/**
 * Material Lab
 *
 * Glass on a screen built the way the Daylight boards build it: an ambient
 * sky glow at the top that takes the color of the listing's start time, flat
 * content (photos, titles, times), and glass only on what floats over that
 * content: the back and share buttons, the title capsule, the chips on the
 * photos and the buy bar. The rows under the first photo switch the sky, the
 * material and the blur, so the same screen can be compared on iOS, Android
 * and the web, with blur and without.
 */

const COLUMN_MAX_WIDTH = 560;
const CONTROL_SIZE = 44;
const BAR_HEIGHT = 60;
/** The floating bars keep their height, as a navigation bar does, so their text stops at iOS's largest standard size. */
const FLOATING_TEXT_MAX_SCALE = 1.35;
const DOT_SIZE = 8;
const SWATCH_SIZE = 32;
const SWATCH_RING = 2;
const PHOTO_HEIGHT = 240;
const GLOW_HEIGHT = 860;

const MATERIALS: { value: GlassMaterial; label: string }[] = [
  { value: "thin", label: "Thin" },
  { value: "regular", label: "Regular" },
  { value: "thick", label: "Thick" },
];

const EVENTS = [
  { id: "walk", title: "Christmas Walk at Fowler Park", venue: "Fowler Park", photo: require("@/assets/media/landscape.jpg") },
  { id: "market", title: "Winter Market on the Square", venue: "Downtown", photo: require("@/assets/media/portrait.jpg") },
  { id: "show", title: "Holiday Lights Drive-Through", venue: "Fairgrounds", photo: require("@/assets/media/square.jpg") },
] as const;

export default function MaterialLabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const [skyId, setSkyId] = useState(SKIES[1].id);
  const [material, setMaterial] = useState<GlassMaterial>("regular");
  const [blur, setBlur] = useState(true);
  const sky = SKIES.find((entry) => entry.id === skyId) ?? SKIES[0];
  const timeColor = theme.dark ? sky.color : sky.ink;

  const topInset = insets.top + spacing.sm;
  const bottomInset = insets.bottom + spacing.md;

  return (
    <GlassScene style={styles.scene}>
      <GlassBackdrop style={styles.fill}>
        <NativeHeaderScrollView
          style={styles.fill}
          contentContainerStyle={{
            paddingTop: topInset + CONTROL_SIZE + spacing.lg,
            paddingBottom: bottomInset + BAR_HEIGHT + spacing.xl,
          }}
          testID="material-lab-scroll"
        >
          <OverscrollPinnedBackdrop style={styles.glow}>
            <AmbientGlow colors={sky.glow} style={StyleSheet.absoluteFill} />
          </OverscrollPinnedBackdrop>
          <View style={styles.column}>
            <View style={styles.header}>
              <StyledText semantic="caption" style={styles.dim}>Friday, December 4</StyledText>
              <StyledText size="display" fontWeight="bold" accessibilityRole="header">{sky.label}</StyledText>
              <StyledText size="xxl" fontWeight="bold" style={{ color: timeColor }}>{sky.time}</StyledText>
            </View>

            <EventCard event={EVENTS[0]} sky={sky} material={material} blur={blur} timeColor={timeColor} />

            <ItemGroup title="Material" testID="material-lab-controls">
              <Item>
                <ItemContent>
                  <ItemTitle>Sky</ItemTitle>
                  <ItemDescription>The start time's color: the glow, the dot, the action</ItemDescription>
                </ItemContent>
              </Item>
              <View accessibilityRole="radiogroup" accessibilityLabel="Sky" style={styles.swatches}>
                {SKIES.map((entry) => {
                  const selected = entry.id === sky.id;
                  return (
                    <Pressable
                      key={entry.id}
                      accessibilityRole="radio"
                      accessibilityLabel={`${entry.label}, ${entry.time}`}
                      accessibilityState={{ checked: selected }}
                      aria-checked={selected}
                      onPress={() => setSkyId(entry.id)}
                      {...webSpacePress()}
                      style={styles.swatchCell}
                    >
                      <View
                        style={[
                          styles.swatchRing,
                          { borderColor: selected ? theme.colors.foreground : "transparent" },
                        ]}
                      >
                        <View style={[styles.swatch, { backgroundColor: entry.color }]} />
                      </View>
                      <StyledText size="sm" style={selected ? undefined : styles.dim} numberOfLines={1}>{entry.label}</StyledText>
                    </Pressable>
                  );
                })}
              </View>
              <Item>
                <ItemContent>
                  <ItemTitle>Thickness</ItemTitle>
                  <ItemDescription>Thin for chips on photos, regular for bars, thick for panels</ItemDescription>
                </ItemContent>
              </Item>
              <View style={styles.segment}>
                <SegmentedControl
                  values={MATERIALS.map((entry) => entry.label)}
                  value={MATERIALS.find((entry) => entry.value === material)?.label}
                  onValueChange={(label) => setMaterial(MATERIALS.find((entry) => entry.label === label)?.value ?? material)}
                />
              </View>
              <Item onPress={() => setBlur((on) => !on)}>
                <ItemContent>
                  <ItemTitle>Blur</ItemTitle>
                  <ItemDescription>Off shows the solid fill old Android and Reduce Transparency get</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Switch checked={blur} onCheckedChange={setBlur} accessibilityLabel="Blur" />
                </ItemActions>
              </Item>
              <Item>
                <ItemContent>
                  <ItemTitle>Appearance</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <ThemeToggle />
                </ItemActions>
              </Item>
            </ItemGroup>

            {EVENTS.slice(1).map((event) => (
              <EventCard key={event.id} event={event} sky={sky} material={material} blur={blur} timeColor={timeColor} />
            ))}
          </View>
        </NativeHeaderScrollView>
      </GlassBackdrop>

      {Platform.OS === "ios" ? null : (
        <View
          style={[
            styles.edgeFade,
            {
              height: insets.top + spacing.lg,
              backgroundImage: `linear-gradient(to bottom, ${withAlpha(theme.colors.background, 0.92)}, ${withAlpha(theme.colors.background, 0)})`,
            } as ViewStyle,
          ]}
        />
      )}

      <View style={[styles.floatingLayer, { top: topInset }]}>
        <View style={styles.floatingRow}>
          <GlassButton icon="arrow-left" label="Back" blur={blur} onPress={() => goBackOr(router, SHOWCASE_ROUTES.looks as Href)} />
          <Glass material={material} blur={blur} style={styles.capsule}>
            <StyledText semantic="label" numberOfLines={1} maxFontSizeMultiplier={FLOATING_TEXT_MAX_SCALE}>Material lab</StyledText>
          </Glass>
          <GlassButton icon="share" label="Share" blur={blur} onPress={() => notify.info("You pressed Share")} />
        </View>
      </View>

      <View style={[styles.floatingLayer, { bottom: bottomInset }]}>
        <View style={styles.floatingRow}>
          <Glass material={material} blur={blur} style={styles.buyBar}>
            {/* Straight inside the Glass, with no wrapping View: on web the
                glyph is a bare <svg> and has to paint over the tint (#268). */}
            <Icon name="calendar" size={spacing.iconMd} decorative />
            <View style={styles.fill}>
              <StyledText size="lg" fontWeight="bold" numberOfLines={1} maxFontSizeMultiplier={FLOATING_TEXT_MAX_SCALE}>Free to $15</StyledText>
              <StyledText semantic="caption" numberOfLines={1} maxFontSizeMultiplier={FLOATING_TEXT_MAX_SCALE} style={styles.dim}>{`Fri & Sat · ${sky.time}`}</StyledText>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => notify.info("You pressed Get tickets")}
              style={[styles.action, { backgroundColor: sky.color }]}
            >
              <StyledText semantic="label" numberOfLines={1} maxFontSizeMultiplier={FLOATING_TEXT_MAX_SCALE} style={{ color: SKY_INK_ON_FILL }}>Get tickets</StyledText>
            </Pressable>
          </Glass>
        </View>
      </View>
    </GlassScene>
  );
}

function GlassButton({ icon, label, blur, onPress }: { icon: IconName; label: string; blur: boolean; onPress: () => void }) {
  return (
    <Glass variant="control" interactive blur={blur} style={buttonStyle}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={pressFill}>
        <Icon name={icon} size={spacing.iconMd} decorative />
      </Pressable>
    </Glass>
  );
}

function EventCard({
  event,
  sky,
  material,
  blur,
  timeColor,
}: {
  event: (typeof EVENTS)[number];
  sky: Sky;
  material: GlassMaterial;
  blur: boolean;
  timeColor: string;
}) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  return (
    <View style={styles.event}>
      <View style={[styles.photo, { boxShadow: `0px 14px 130px -22px ${withAlpha(sky.color, 0.16)}` } as ViewStyle]}>
        <Image source={event.photo} alt="" fill fit="cover" />
        <Glass material={material === "regular" ? "thin" : material} blur={blur} style={styles.chip}>
          <View style={[styles.dot, { backgroundColor: sky.color, boxShadow: `0px 0px 8px ${withAlpha(sky.color, 0.55)}` } as ViewStyle]} />
          <StyledText size="sm" fontWeight="semibold">{`Until ${sky.time}`}</StyledText>
        </Glass>
      </View>
      <View style={styles.eventText}>
        <StyledText size="lg" fontWeight="semibold">{event.title}</StyledText>
        <StyledText semantic="caption" style={styles.dim}>
          <StyledText semantic="caption" style={{ color: timeColor }}>{sky.time}</StyledText>
          {` · ${event.venue}`}
        </StyledText>
      </View>
    </View>
  );
}

const buttonStyle: ViewStyle = { width: CONTROL_SIZE, height: CONTROL_SIZE };
const pressFill: ViewStyle = { flex: 1, alignItems: "center", justifyContent: "center" };

const createStyles = (theme: Theme) => StyleSheet.create({
  // eslint-disable-next-line expo-ui/no-restyle -- GlassScene is a bare View that paints nothing; the page's fill is this screen's
  scene: { flex: 1, backgroundColor: theme.colors.background },
  fill: { flex: 1 },
  glow: { position: "absolute", top: -spacing.xxl, left: 0, right: 0, height: GLOW_HEIGHT },
  column: { width: "100%", maxWidth: COLUMN_MAX_WIDTH, alignSelf: "center", gap: spacing.xl },
  header: { paddingHorizontal: spacing.screenPadding, gap: spacing.xs },
  dim: { color: theme.colors.textDim },
  segment: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  swatches: { flexDirection: "row", paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  swatchCell: { flex: 1, alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xs },
  swatchRing: {
    padding: SWATCH_RING,
    borderWidth: SWATCH_RING,
    borderRadius: spacing.radiusFull,
  },
  swatch: { width: SWATCH_SIZE, height: SWATCH_SIZE, borderRadius: spacing.radiusFull },
  edgeFade: { position: "absolute", top: 0, left: 0, right: 0, pointerEvents: "none" },
  event: { gap: spacing.sm },
  photo: {
    marginHorizontal: spacing.screenPadding,
    height: PHOTO_HEIGHT,
    borderRadius: spacing.radius2xl,
    overflow: "hidden",
    backgroundColor: theme.colors.muted,
  },
  chip: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: spacing.radiusFull },
  eventText: { paddingHorizontal: spacing.screenPadding, gap: spacing.xxs },
  floatingLayer: { position: "absolute", left: 0, right: 0, alignItems: "center", pointerEvents: "box-none" },
  floatingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.screenPadding,
    maxWidth: COLUMN_MAX_WIDTH,
    width: "100%",
    pointerEvents: "box-none",
  },
  capsule: {
    flex: 1,
    height: CONTROL_SIZE,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  buyBar: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
  },
  action: {
    height: CONTROL_SIZE + spacing.xxs,
    paddingHorizontal: spacing.lg,
    borderRadius: spacing.radiusFull,
    alignItems: "center",
    justifyContent: "center",
  },
});

const themedStyles = createThemedStyles(createStyles);

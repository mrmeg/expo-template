/**
 * Working samples the previews, examples and playgrounds share.
 *
 * A sample in the gallery does what it says when someone presses it. Where the
 * real thing would need an app behind it (saving, opening a report), the press
 * says so in a notification instead of doing nothing (`pressed`).
 */

import React from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { Button, type ButtonProps } from "@mrmeg/expo-ui/components/Button";
import { ErrorBoundary, type ErrorFallbackProps } from "@mrmeg/expo-ui/components/ErrorBoundary";
import { Glass, GlassBackdrop, GlassScene } from "@mrmeg/expo-ui/components/Glass";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { Image } from "@mrmeg/expo-ui/components/Image";
import { MediaControlButton, type MediaControlButtonSize } from "@mrmeg/expo-ui/components/MediaControlButton";
import { MediaScrubber, type MediaScrubberTone } from "@mrmeg/expo-ui/components/MediaScrubber";
import { BodyText, CaptionText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { palette, spacing, type GlassMaterial } from "@mrmeg/expo-ui/constants";
import { formatMediaTime } from "@mrmeg/expo-ui/lib";
import { notify } from "@mrmeg/expo-ui/state";

import { useClipboard } from "@/client/hooks/useClipboard";
import { SHOWCASE_ROUTES } from "@/client/showcase/filters";
import { PICTURES } from "@/client/showcase/pictures";

// ---------------------------------------------------------------------------
// Presses
// ---------------------------------------------------------------------------

/** An `onPress` for a sample whose real action needs an app: it says the press arrived. */
export const pressed = (label: string) => () => {
  notify.info(label ? `You pressed "${label}"` : "You pressed the button", { duration: 2000 });
};

/** A `Button` that says it was pressed, for the ones shown for their look. */
export function SampleButton(props: ButtonProps & { text: string }) {
  return <Button {...props} onPress={pressed(props.text)} />;
}

/** Copies the address of the page it is on, and says so on the button. Takes the props a `Tooltip` trigger passes down. */
export function CopyLinkButton({ onPress, ...props }: ButtonProps) {
  const { copy, copied, error } = useClipboard();
  return (
    <Button
      preset="outline"
      size="sm"
      {...props}
      text={copied ? "Link copied" : error ? "Couldn't copy" : "Copy link"}
      onPress={(event) => {
        onPress?.(event);
        void copy(
          Platform.OS === "web" ? window.location.href : Linking.createURL("/components/Tooltip"),
        );
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Glass
// ---------------------------------------------------------------------------

/** A picture with glass floating over it: a chip, or the round button that `control` is for. */
export function GlassSample({
  material = "regular",
  blur = true,
  control = false,
}: {
  material?: GlassMaterial;
  blur?: boolean;
  control?: boolean;
}) {
  const [saved, setSaved] = React.useState(false);
  return (
    <View style={styles.glassFrame}>
      <GlassScene style={styles.glassScene}>
        <GlassBackdrop style={StyleSheet.absoluteFill}>
          <Image source={PICTURES.lake.source} alt="" style={StyleSheet.absoluteFill} />
        </GlassBackdrop>
        {control ? (
          <Glass variant="control" interactive style={styles.glassControl}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save"
              accessibilityState={{ selected: saved }}
              onPress={() => setSaved((value) => !value)}
              style={styles.glassControlPress}
            >
              <Icon name={saved ? "check" : "heart"} size={spacing.iconMd} color="foreground" decorative />
            </Pressable>
          </Glass>
        ) : (
          <Glass material={material} blur={blur} style={styles.glassChip}>
            <SansSerifText size="sm" fontWeight="medium">Lake view</SansSerifText>
          </Glass>
        )}
      </GlassScene>
    </View>
  );
}

/** The Material lab has glass on a whole scrolling screen, so the Glass page points there. */
export function MaterialLabButton() {
  const router = useRouter();
  return (
    <Button
      preset="outline"
      size="sm"
      text="Open the Material lab"
      onPress={() => router.push(SHOWCASE_ROUTES.materialLab as never)}
    />
  );
}

// ---------------------------------------------------------------------------
// Notification
// ---------------------------------------------------------------------------

/** Long enough to read the spinner, short enough to wait for. */
const SAMPLE_WAIT_MS = 1500;

/** `notify.promise` around a wait that stands in for a request. */
export function NotifyPromiseButton() {
  const [busy, setBusy] = React.useState(false);
  const save = async () => {
    setBusy(true);
    await notify.promise(new Promise((resolve) => setTimeout(resolve, SAMPLE_WAIT_MS)), {
      loading: "Saving…",
      success: "Profile saved",
      error: "Couldn't save your profile",
    });
    setBusy(false);
  };
  return <Button preset="outline" size="sm" text="Save profile" disabled={busy} onPress={() => void save()} />;
}

// ---------------------------------------------------------------------------
// ErrorBoundary
// ---------------------------------------------------------------------------

/** Throws while it renders once pressed. The state is inside the boundary, so "Try again" starts it fresh. */
function BreakableSection() {
  const [broken, setBroken] = React.useState(false);
  if (broken) throw new Error("Sample error: this section could not be drawn");
  return (
    <View style={styles.section}>
      <BodyText style={styles.centered}>Break this section and the rest of the page keeps working.</BodyText>
      <Button preset="outline" size="sm" text="Break it" style={styles.centeredButton} onPress={() => setBroken(true)} />
    </View>
  );
}

function InlineFallback({ resetError }: ErrorFallbackProps) {
  return (
    <View accessibilityRole="alert" style={styles.section}>
      <BodyText style={styles.centered}>Recent orders could not load.</BodyText>
      <Button preset="link" size="sm" text="Load them again" style={styles.centeredButton} onPress={resetError} />
    </View>
  );
}

export function ErrorBoundarySample({ custom = false }: { custom?: boolean }) {
  return (
    // The kit's fallback fills the boundary's box, so the box has a height.
    <View style={styles.boundary}>
      <ErrorBoundary catchErrors="always" FallbackComponent={custom ? InlineFallback : undefined}>
        <BreakableSection />
      </ErrorBoundary>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Media controls
// ---------------------------------------------------------------------------

interface MediaControlSampleProps {
  control: "play" | "mute";
  size?: MediaControlButtonSize;
  disabled?: boolean;
}

/** The control alone, so two can share one picture. */
export function MediaControlSample({ control, size, disabled }: MediaControlSampleProps) {
  const [on, setOn] = React.useState(false);
  const toggle = () => setOn((value) => !value);
  return control === "play" ? (
    <MediaControlButton
      icon={on ? "pause" : "play"}
      accessibilityLabel={on ? "Pause" : "Play"}
      size={size}
      disabled={disabled}
      onPress={toggle}
    />
  ) : (
    <MediaControlButton
      icon={on ? "volume-x" : "volume-2"}
      accessibilityLabel="Mute"
      selected={on}
      size={size}
      disabled={disabled}
      onPress={toggle}
    />
  );
}

/** A video frame for the overlay controls, which are drawn to read over a picture. */
export function PictureStage({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.picture}>
      <Image source={PICTURES.city.source} alt="" style={StyleSheet.absoluteFill} />
      <View style={styles.pictureContent}>{children}</View>
    </View>
  );
}

export const SCRUBBER_DURATION = 180;
export const SCRUBBER_BUFFERED = 120;

/** A seek bar over nothing that plays: the thumb goes where it is dragged and the time follows. */
export function ScrubberSample({
  tone = "default",
  buffered = true,
  disabled = false,
}: {
  tone?: MediaScrubberTone;
  buffered?: boolean;
  disabled?: boolean;
}) {
  const [position, setPosition] = React.useState(42);
  const overlay = tone === "overlay";
  const bar = (
    <View style={styles.scrubber}>
      <MediaScrubber
        value={position}
        duration={SCRUBBER_DURATION}
        buffered={buffered ? SCRUBBER_BUFFERED : undefined}
        tone={tone}
        disabled={disabled}
        onScrubChange={setPosition}
        onScrubEnd={setPosition}
      />
      <View style={styles.times}>
        <CaptionText style={overlay ? styles.overlayTime : undefined}>{formatMediaTime(position)}</CaptionText>
        <CaptionText style={overlay ? styles.overlayTime : undefined}>{formatMediaTime(SCRUBBER_DURATION)}</CaptionText>
      </View>
    </View>
  );
  return overlay ? <View style={styles.frame}>{bar}</View> : bar;
}

const GLASS_CONTROL = 44;

const styles = StyleSheet.create({
  glassFrame: {
    width: 176,
    height: 112,
    borderRadius: spacing.radiusMd,
    overflow: "hidden",
  },
  glassScene: {
    flex: 1,
  },
  glassChip: {
    position: "absolute",
    left: spacing.sm,
    bottom: spacing.sm,
    paddingHorizontal: spacing.smd,
    paddingVertical: spacing.xs,
  },
  glassControl: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    width: GLASS_CONTROL,
    height: GLASS_CONTROL,
  },
  glassControlPress: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  boundary: {
    alignSelf: "stretch",
    height: 260,
  },
  section: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  centered: {
    textAlign: "center",
  },
  centeredButton: {
    alignSelf: "center",
  },
  picture: {
    alignSelf: "stretch",
    minWidth: 160,
    height: 132,
    borderRadius: spacing.radiusMd,
    overflow: "hidden",
  },
  pictureContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  scrubber: {
    alignSelf: "stretch",
  },
  times: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.smd,
  },
  // A video frame is black in both color schemes, and so is what is drawn on it.
  frame: {
    alignSelf: "stretch",
    padding: spacing.sm,
    borderRadius: spacing.radiusMd,
    backgroundColor: palette.black,
  },
  overlayTime: {
    color: palette.white,
  },
});

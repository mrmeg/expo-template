import { useRef, useState } from "react";
import { PanResponder, Platform, View } from "react-native";
import { palette } from "../../constants/colors";
import { useWindowInsets } from "../../hooks/useWindowInsets";
import { dragIntent } from "../../lib/mediaZoom";
import { Icon } from "../../components/Icon";
import { Image } from "../../components/Image";
import { Video } from "../../components/Video";
import { type VideoItem, styles, type PageCommon, hiddenWhenInactive } from "./shared";

/** A video page that is not the shown one: its poster (or black) and a play glyph. No player exists for it. */
function VideoPoster({ item, testID }: { item: VideoItem; testID: string }) {
  const hasPoster = item.poster !== undefined && item.poster !== null && item.poster !== "";
  return (
    <View style={[styles.fill, styles.poster]} testID={`${testID}-poster`}>
      {hasPoster ? <Image source={item.poster ?? null} alt="" fill fit="contain" transition={0} style={styles.clearSurface} /> : null}
      <View style={[styles.playGlyph, styles.passive]} testID={`${testID}-play-glyph`}>
        <Icon name="play" size={28} color={palette.white} />
      </View>
    </View>
  );
}

interface VideoPageProps extends PageCommon {
  item: VideoItem;
  videoControls: "custom" | "native";
  autoPlay: boolean;
  onControlsVisibilityChange?: (visible: boolean) => void;
}

/** Only the shown page mounts a `Video`; leaving it unmounts the player, which stops playback. */
export function VideoPage({
  item,
  active,
  width,
  height,
  videoControls,
  autoPlay,
  swipeToDismiss,
  dismiss,
  onControlsVisibilityChange,
  testID,
}: VideoPageProps) {
  const insets = useWindowInsets();
  const latest = useRef({ swipeToDismiss, dismiss });
  latest.current = { swipeToDismiss, dismiss };

  // A vertical drag that no control claimed closes the viewer. The scrubber and the buttons claim their own
  // touches first (a child wins the bubbling `onMoveShouldSet`), so seeking never drags the page.
  const [responder] = useState(() =>
    Platform.OS === "web"
      ? null
      : PanResponder.create({
          onMoveShouldSetPanResponder: (_event, gesture) =>
            latest.current.swipeToDismiss &&
            gesture.numberActiveTouches === 1 &&
            dragIntent(gesture.dx, gesture.dy) === "vertical",
          onPanResponderTerminationRequest: () => false,
          onPanResponderMove: (_event, gesture) => latest.current.dismiss.move(gesture.dy),
          onPanResponderRelease: (_event, gesture) => latest.current.dismiss.release(gesture.dy, gesture.vy),
          onPanResponderTerminate: () => latest.current.dismiss.cancel(),
        }),
  );

  return (
    <View
      style={[styles.page, { width, height }]}
      {...hiddenWhenInactive(active)}
      {...responder?.panHandlers}
      testID={`${testID}-video-page`}
    >
      {active ? (
        // The page fills the window, but `Video`'s bar sits at its bottom edge: inset it so the scrubber clears the
        // home indicator, and in landscape the notch and the rounded corners. Zero on web and in a plain window.
        <View
          style={[styles.fill, { left: insets.left, right: insets.right, bottom: insets.bottom }]}
          testID={`${testID}-video-inset`}
        >
          <Video
            source={item.source}
            controls={videoControls}
            fill
            fit="contain"
            poster={item.poster}
            autoPlay={autoPlay}
            allowsFullscreen={false}
            title={item.title}
            onControlsVisibilityChange={onControlsVisibilityChange}
            testID={`${testID}-video`}
          />
        </View>
      ) : (
        <VideoPoster item={item} testID={testID} />
      )}
    </View>
  );
}

/**
 * The layer a modal overlay draws in, and what it hides from a screen reader.
 * Internal: the exports map blocks it.
 *
 * iOS and the web know a modal view and skip everything behind one. Android has
 * no such thing for an overlay drawn in the app's own window, as `Drawer`,
 * `Dialog`, `AlertDialog`, `Select`, `DropdownMenu` and `Popover` are: TalkBack
 * went on to the buttons of the page behind. So on Android the open layers are
 * listed here, `UIProvider` hides the page while there is one, and each layer
 * hides itself while another is open above it. (`BottomSheet` and the media
 * viewers have a window of their own, which TalkBack keeps to.)
 *
 * A layer is listed only while the portal host really shows it. An overlay can
 * be open and draw nothing (a menu whose trigger was never measured), and a page
 * hidden behind nothing cannot be used at all.
 */
import * as React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";
import { ButtonStackContext } from "./buttonStack";

interface Layer {
  id: string;
  /** The portal host's name; `undefined` is the one `UIProvider` mounts. */
  host: string | undefined;
  open: boolean;
  /** False from unmounting until the layer is back or dropped. */
  mounted: boolean;
}

/** In the order they were opened, which is the order the host draws them in. */
let layers: readonly Layer[] = [];
const listeners = new Set<() => void>();

function setLayers(next: readonly Layer[]): void {
  layers = next;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const nothingOpen = () => false;

/**
 * A layer that comes back in the same commit keeps its place. When one overlay
 * leaves the portal host, which lists them without keys, React remounts some of
 * the others, though the host still draws them in the old order.
 */
function addLayer(id: string, host: string | undefined): () => void {
  const added: Layer = { id, host, open: false, mounted: true };
  // Moved to another host it is drawn there last.
  setLayers(
    layers.some((layer) => layer.id === id && layer.host === host)
      ? layers.map((layer) => (layer.id === id ? added : layer))
      : [...layers.filter((layer) => layer.id !== id), added],
  );
  return () => {
    setLayers(layers.map((layer) => (layer.id === id ? { ...layer, open: false, mounted: false } : layer)));
    queueMicrotask(() => {
      if (layers.some((layer) => !layer.mounted)) setLayers(layers.filter((layer) => layer.mounted));
    });
  };
}

interface ModalLayerProps {
  /** The overlay's own id, the same for as long as the overlay is there. Also its `key`. */
  id: string;
  /** False while the overlay animates out: what is behind it is back in reach at once. */
  open: boolean;
  /** The `portalHost` the overlay was given. */
  host?: string;
  children: React.ReactNode;
}

function AndroidModalLayer({ id, open, host, children }: ModalLayerProps) {
  React.useLayoutEffect(() => addLayer(id, host), [id, host]);

  React.useLayoutEffect(() => {
    setLayers(layers.map((layer) => (layer.id === id ? { ...layer, open } : layer)));
  }, [id, host, open]);

  const isCovered = () => {
    const index = layers.findIndex((layer) => layer.id === id);
    return index >= 0 && layers.slice(index + 1).some((layer) => layer.open && layer.host === host);
  };
  const covered = React.useSyncExternalStore(subscribe, isCovered, nothingOpen);

  return (
    <View
      // Never flattened away: a view that comes and goes with the prop below
      // would move the native views inside it, and a field there lose its focus.
      collapsable={false}
      importantForAccessibility={covered || !open ? "no-hide-descendants" : "auto"}
      style={[StyleSheet.absoluteFill, styles.layer]}
    >
      {children}
    </View>
  );
}

/**
 * Around everything a modal overlay puts in its portal. Give it its `id` as its
 * `key` too: the portal host lists its overlays without keys, and when one leaves
 * React would hand its instance to the next.
 */
export function ModalLayer(props: ModalLayerProps): React.JSX.Element {
  const children = <ButtonStackContext value={false}>{props.children}</ButtonStackContext>;
  if (Platform.OS === "ios") return <FullWindowOverlay>{children}</FullWindowOverlay>;
  if (Platform.OS === "android") return <AndroidModalLayer {...props}>{children}</AndroidModalLayer>;
  return children;
}

/**
 * Around the page in `UIProvider`, on Android. Only overlays in the provider's
 * own host count: one with a `portalHost` name may sit inside this page, and
 * would be hidden along with it.
 */
export function PageBehindLayers({ active, children }: { active: boolean; children: React.ReactNode }): React.JSX.Element {
  const isBehind = () => active && layers.some((layer) => layer.open && layer.host === undefined);
  const behind = React.useSyncExternalStore(subscribe, isBehind, nothingOpen);
  return (
    <View
      collapsable={false}
      importantForAccessibility={behind ? "no-hide-descendants" : "auto"}
      style={styles.page}
    >
      {children}
    </View>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  layer: { pointerEvents: "box-none" },
  page: { flex: 1 },
});

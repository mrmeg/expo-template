/**
 * The orientations a full-window `Modal` supports (`Dialog`, `MediaViewer`):
 * the app's own orientation mask instead of React Native's portrait-only
 * default. Internal: not in the `lib` barrel, and blocked in the export map.
 */
export const SUPPORTED_ORIENTATIONS = [
  "portrait",
  "portrait-upside-down",
  "landscape",
  "landscape-left",
  "landscape-right",
] as const;

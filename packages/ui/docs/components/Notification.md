---
components: [Notification]
use-for: "Global toast surface"
instead-of: "Screen-local toast state"
---

# Notification

Show one with `notify` from `@mrmeg/expo-ui/state` (`success`, `error`, `warning`, `info`, `loading`, `hide`, `promise`); the root `UIProvider` draws it. A toast dismisses after 4 s (`DEFAULT_NOTIFICATION_DURATION`) unless given a `duration`, and `duration: 0` keeps it up until dismissed. `position` is `"top"` (default) or `"bottom"`.

- Placement is the global stack's job, so do not position a toast yourself. Bottom toasts still need to clear a tab bar: the layout that owns the bar calls `useNotificationOffset({ bottom })` (`@mrmeg/expo-ui/hooks`) with the bar's distance from the window edge, inset included (`useBottomTabBarHeight()` for a JS `<Tabs>` layout, the bar height plus `useWindowInsets().bottom` for `NativeTabs`), and `null` while the bar is hidden. The toast then sits 8 pt past the larger of the safe-area inset and the offset. Call the hook inside the navigator (a descendant of `<Tabs>` for `useBottomTabBarHeight()`).
- The status glyph takes `destructive`, `success` or `warning`, darkened (lightened in dark) only as far as it needs to read at 3:1 on the toast, so a bright amber `warning` works there as it is.
- To read the store in a component, use zustand's `useStore(globalUIStore, selector)`, not `globalUIStore()`. The React Compiler treats only `use*` calls as hooks, caches the bare call, and the next render crashes with React error #311.
- `notify.loading` never dismisses itself: it stays until another toast replaces it or `notify.hide()` runs, so pair it with one of those on every path, failure included (`notify.promise` does this for you).
- Write the title as the whole message ("Profile updated", not "Success"); `messages` are for a detail line under it.

```tsx
import { notify } from "@mrmeg/expo-ui/state";

notify.success("Profile updated", { messages: ["Your changes were saved."], action: { label: "View", onPress: openProfile } });
notify({ type: "error", title: "Upload failed", action: { label: "Try again", onPress: retryUpload } });

await notify.promise(saveProfile(), {
  loading: "Saving…",
  success: "Profile saved",
  error: "Couldn't save your profile",
});
```

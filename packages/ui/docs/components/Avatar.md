---
components: [Avatar, AvatarGroup]
also: [AvatarGroup]
use-for: "Profile images with initials/icon fallback"
instead-of: "Circles with a nested `Image` plus initials `Text`"
---

# Avatar

Pass both `source` and `name` when you have both: `name` gives the initials shown while the image loads or after it fails, and the default accessibility label. In an `AvatarGroup`, set `size` and `shape` on the group; members inherit them. Each member stays its own screen-reader stop, so the group needs no `accessible` wrapper.

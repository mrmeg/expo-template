---
components: [KeyboardAvoidingView]
use-for: "Native keyboard-aware layout root"
instead-of: "Repeated app-local keyboard wrappers"
---

# KeyboardAvoidingView

`UIProvider` already mounts one at the root, and `Dialog` and `BottomSheet` own their own avoidance. Add one only for a subtree none of those reach; a second one inside them pads twice.

---
components: [Alert]
use-for: "Cross-platform imperative alerts"
instead-of: "`window.alert` or duplicated RN/web branching"
---

# Alert

On web `Alert.show` falls back to the browser's `confirm` or `alert`: your button labels are not shown, and only one confirm and one cancel button act. Use `AlertDialog` when the labels matter or there are more than two choices.

Without `buttons` the native alert has one button, "OK", which goes through `configureExpoUiI18n` (`alert.ok`).

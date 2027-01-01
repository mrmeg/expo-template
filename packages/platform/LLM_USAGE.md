# Using @mrmeg/expo-platform

- Import `defineNotification`, `notificationAction` and the push operation
  definitions from `@mrmeg/expo-platform/push`. Place definitions in core
  and server bindings in the server layer.
- Pass the app's ops adapter and kinds to
  `createPushServer({ adapter, kinds })` from `@mrmeg/expo-platform/push/server`.
  Run `await push.install()`. Add `...push.operations` and `...push.effects`
  to the runtime and start the outbox sweeper. Pass the app's trusted IP
  resolver to `createHttpHandler`.
- Queue `push.notify` with `{ kind, to, data, exceptDeviceId? }` from the
  operation that changes the underlying state. A kind whose
  `strings` quote data declares `push`: the words (and data) for a lock screen
  that may be someone else's by the time it arrives. Use `exceptDeviceId` when the initiating device
  already shows the change.
- Create the native client once with `createPushClient(options)`. Supply
  `opsForUser(subject)` bound to that subject's credential. Mount
  `usePush(client)` or call `client.start()` and retain its cleanup.
  Call `requestPermission()` on a user action, `registerForPush()` when
  refreshing an authorized registration, and `unregister(leavingUserId)`
  during sign-out. That call fails offline, so while signed out also call
  `unregister()` at launch and on return to the app. On return while signed in,
  call `registerForPush()` if the device is not registered yet.
- The settings operations are `preferences`, `setPreference` and
  `setQuietHours`. `preferences` returns `{ kinds, quietHours }`.
  Set `quietHours: null` to clear them. Use `inbox` and `markRead` for
  optional inbox rows.
- Import `createWellKnownHandler` from `/links`, `buildIcs` from
  `/calendar`, and use `"@mrmeg/expo-platform/plugins"` in Expo config.
  See the [README](README.md) for APNs credentials, effect inputs and calendar rules.

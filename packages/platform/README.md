# @mrmeg/expo-platform

**Status:** not on npm yet. This package requires `@mrmeg/ops` 0.4.

| Entry | Exports |
| --- | --- |
| `@mrmeg/expo-platform/push` | Notification kinds and actions, the seven push operation definitions, the injectable push client and a React hook |
| `@mrmeg/expo-platform/push/server` | Postgres setup, operation handlers, Expo delivery and receipts, and APNs effects |
| `@mrmeg/expo-platform/links` | Apple App Site Association and Android Digital Asset Links handler |
| `@mrmeg/expo-platform/calendar` | RFC 5545 calendar builder |
| `@mrmeg/expo-platform/plugins` | Node CommonJS config plugin for iOS scenes |

## Push setup

Declare notification kinds in the app's core. Use a stable kind name and stable
action IDs. Translators can use `{name}` placeholders for scalar fields from
the payload. The server falls back from the full locale to its language, then
to English, then to the first declared locale. On-device routes and actions
receive JSON data, which may outlive the app version that declared the kind.

```ts
import { defineNotification } from "@mrmeg/expo-platform/push";

export const taskCompleted = defineNotification<{ title: string }>({
  kind: "task.completed",  strings: { en: { title: "Task completed", body: "{title}" } },
  push: { strings: { en: { title: "Task completed", body: "Open the app to see which one." } }, data: () => ({}) },
  route: () => "/tasks",
  urgency: "active",
  mutable: true,
  defaultOn: true,
  inbox: true,
  androidChannel: { id: "tasks", name: "Tasks" },
});
```

On the server, call `createPushServer({ adapter, kinds: [taskCompleted] })` with
the same Postgres adapter used by ops. Run `push.install()` alongside the ops
schema setup. Register `...push.operations` and `...push.effects` with the runtime
and start its sweeper. Tables use the current schema by default. To select
another existing schema or table namespace, pass `schema` or `prefix`. The four
tables default to `platform_push_tokens`, `platform_notification_prefs`,
`platform_quiet_hours` and `platform_inbox`. `status()` inspects package-owned
tables and `uninstall()` drops only those tables.

In an operation handler, enqueue the push after a state change. The write and
outbox entry commit together.

```ts
ctx.effects.enqueue(push.notify, {
  kind: taskCompleted.kind,
  to: task.ownerId,
  data: { title: task.title },
  exceptDeviceId: input.deviceId,
});
```

`exceptDeviceId` leaves out the installation that made the change: the
`deviceId` the app gave its push client, sent along in the operation's input.
`to` accepts a single user ID or up to 1,000. Only a signed-in person can be
reached: a phone registered signed out is nobody's, and nothing is sent to it.

`strings` are the inbox's words, shown to their owner only. The push itself
passes through Expo, Apple and Google and is drawn by the phone without asking
the app, and one accepted for Alice can still arrive after Bob has signed in on
that phone. So a kind whose `strings` quote `{data}` must declare `push`: other
words and, with `push.data`, fewer fields. `push: "full"` sends everything, for
content that may be read by whoever holds the phone.

 `defaultOn` and `mutable` default to `true`.
Only declared mutable kinds appear in `preferences` or accept
`setPreference`. Quiet hours use local wall time in an IANA time zone, allow
overnight windows and are disabled when start equals end. Quiet hours downgrade
alerts and mutable time-sensitive kinds to passive. An immutable time-sensitive
kind keeps its urgency.

A phone that cannot be reached gets the message for up to a day after it was
sent. Set a kind's `ttlSeconds` (at most 28 days) where that is too long or too
short. `collapseKey` replaces an earlier notification with the same key, also
one already shown.

The push HTTP adapter needs a trusted client address for rate limiting. Public
token mutations allow 30 requests per operation and address per minute by
default. Use the ops limiter configuration for a shared rate limiter when the
server has multiple replicas. A caller that presents a token can associate or
detach it. Keep it private. Signed-in unregister only
detaches that subject's token. Signed-out unregister detaches by exact token,
provider and `deviceId`. Both, and registration, carry a `revision`: the server
ignores one that is not later than what it last heard from that installation, so
a request that arrives late cannot undo the next person's. `createPushClient`
numbers its own; for an Apple token the app registers itself, send
`await client.nextRevision()`, which counts on from there. Across two
installation ids there is no such order, so a request still on its way when the
app's storage was cleared can win over the new installation's. Unregistering
an Expo token also detaches that person's Live Activity and widget tokens on the same `deviceId`, and so does registering the phone for someone else. A release without
a session does so only when it finds the Expo registration it names, since a
`deviceId` is no credential: release Apple tokens the app registered itself by
presenting them. An Apple token numbered before
that release or change of hands is not attached when it arrives after it. All return
the same acknowledgment regardless of the current owner. Registration and
unregistration journal only an input digest.

The fan-out effect records an optional inbox row per user and stages one
delivery effect per 100 Expo messages. Each delivery rechecks token ownership
and makes one Expo request for the surviving devices, with no transaction open
while it waits. A device that changes owner during the request may still show
the message, in the words of `push`; while the app is open `isNotificationFor`
keeps it off the screen, and a tap opens nothing for another person. Unrelated successful
batches stay delivered if another batch retries. If tokens of several Expo
projects are mixed, each project's go out as their own batch. Provider
requests can time out after acceptance, so Expo's at-least-once boundary can
still send twice; the second replaces the first on the phone. An Expo request is
given up after 10 seconds and an APNs effect makes at most two of 10 seconds:
keep the runtime's `outbox.leaseMs` above 30 seconds (it is 60 by default), or a
second worker sends while the first still waits. Receipt polling starts 15 minutes after acceptance and removes a token
only when it has not been registered again since. A device that has not
registered for 90 days (`expo.staleAfterDays`) gets nothing until it does.
Live Activity and widget effects keep the Apple token they address in the outbox. Set
`EXPO_ACCESS_TOKEN` if the app enables Expo push security. Each server instance
serves one Expo project.

## Native app

Install `expo-notifications` and add its config plugin to the Expo app. Android
gets a token only with Firebase set up: register the app's package in a Firebase
project and point `android.googleServicesFile` in the app config at its
`google-services.json`. That is apart from the service account key Expo sends
with (`eas credentials`); push needs both, and a new build.
[Expo's guide](https://docs.expo.dev/push-notifications/fcm-credentials/). Supply
the EAS project ID, the stable installation device ID, storage, navigation and
an ops client factory to `createPushClient`. Bind each returned ops client to
the credential for the supplied subject. Start the response listener once
authentication and navigation have initialized. `usePush(client)` subscribes
for a React component and cleans up on unmount.

`registerForPush()` can refresh an existing registration after sign-in or app
start. Only `requestPermission()` prompts. Call `unregister(leavingUserId)`
during sign-out, before another account can register on the same installation.
It uses the token persisted at registration, even if the OS has since issued a
different token. If that call fails, as it does offline, the registration stays
saved and the server keeps notifying the person who left: call `unregister()`
without an argument while signed out, at launch, on return to the app and on a
timer, until it succeeds. With nothing saved (cleared storage) and permission
given, that call makes the phone nobody's. Keep `deviceId` in the same storage.
Each request is given up after 10 seconds. `syncCategories()` creates the action categories and Android
channels and runs before registration or permission requests. The web client
stays idle and its entry keeps Expo Notifications out of the browser module graph.

An action's operation is called with an idempotency key of its own, and the press
counts as handled once the server has answered. One that failed, offline for
example, reports `onError("response")` and runs when the client starts again and
the phone still reports it as the last response. Nobody is told by itself: say
so in `onError` if it matters. With `foreground: false` the button
works only while the app is alive. A closed app does not get the press on Android
(Expo hands it to a background task the app registers itself), and may not on iOS.

A `time-sensitive` kind breaks through Focus on iOS only if the app has Apple's
Time Sensitive Notifications capability
(`ios.entitlements["com.apple.developer.usernotifications.time-sensitive"]: true`);
without it the notification arrives as an ordinary one. On Android its channel is
made with high importance, so it shows a banner over other apps, and so does every
other kind in that channel: give it an `androidChannel` of its own. Android never
lets an app raise a channel that exists, so choose before the first release.

On Android, passive messages use the low-importance silent channel. On iOS
they request passive interruption and omit sound. Foreground presentation is
the app's Expo notification handler: show nothing when
`isNotificationFor(userId, request.content.data)` is false. Call
`dismissForeign()` when the person changes and on return to the app, to take the
last one's notifications off the lock screen. On Android it knows those drawn
while the app was in the background by their tag, which names the recipient's id.

## APNs effects

Set `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_KEY_P8` and `APNS_BUNDLE_ID` or pass
`apple.credentials`. Register native Apple tokens with provider
`apns-live-activity` or `apns-widget`. Each effect expects a target
`{ to, token, environment?, collapseId?, expiration?, priority? }` and checks
that the token belongs to that user and provider. Start, update and end accept
`contentState` and optional `staleDate`. Start also takes `attributesType`,
`attributes` and `alert: { title, body }`. End accepts `dismissalDate`.
The widget reload effect accepts the target alone. Time fields are Unix seconds.

Missing credentials cause a permanent failure with one log entry per dead
effect. APNs authentication uses ES256 and caches the JWT for 50 minutes.
The default transport uses `node:http2` on Node and Bun. Bun 1.3.14's default
fetch does not negotiate HTTP/2 with APNs. The HTTP/2 transport and Expo fetch
can be injected in tests. [Apple provider authentication](https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns) · [Bun HTTP/2 fetch](https://bun.com/blog/release-notes/bun-v1.3.14)

## Links, calendar and iOS scenes

- `createWellKnownHandler({ ios, android })` accepts either platform's
  configuration. Apple `paths` accepts path strings and ordered
  `{ path, exclude }` entries. Supply Android signing certificate SHA-256
  fingerprints with 32 colon-separated hexadecimal bytes. Mount before
  redirects or an app catch-all. Missing configuration returns an empty 404.
- `buildIcs(events, { stamp, productId, defaultDurationMinutes })` uses a
  caller-supplied stable `uid` per event. All-day `end` is the last included
  day. Timed values accept Date objects or ISO timestamps with offsets.
  Pass `timeZone` with a local ISO wall time to convert it to UTC. A repeated
  DST time uses its earlier instant and a skipped wall time raises an error.
- Add `"@mrmeg/expo-platform/plugins"` to the Expo app's config plugins for
  prebuild. The CommonJS entry also exposes `withIosSceneLifecycle`. It sizes
  the window and makes it key before React Native measures, which Expo's own
  delegate does not: without it iOS 27 can draw the app in the top of the
  screen with black below. Where the `expo` package has a scene delegate (SDK 58
  and later patches of 57) the plugin writes a small subclass of it in place of
  the template's empty one; for older ones it writes a whole delegate. On SDK 57
  it also moves the window out of the template's AppDelegate. It keeps a
  SceneDelegate you have edited, and a scene manifest of your own.

Run `bun run pkg platform test` for the unit suites. For database suites set
`PLATFORM_TEST_DATABASE_URL` to a local test database and run
`bun run --cwd packages/platform test:db`.

# NitroUI Notifications

Push and local notifications for NitroUI on iOS (`UNUserNotificationCenter` + APNs) and Android (`NotificationManagerCompat` + `POST_NOTIFICATIONS` + notification channels + optional FCM), plus a drop-in `expo-notifications` compatibility adapter.

## Installation

Add `nitro-notifications` as an app dependency, install packages, and prepare native projects:

```sh
bun add nitro-notifications
bun run postinstall
```

`nitro-ui prepare` automatically generates Nitro bindings, links the Swift package on iOS, and registers `com.margelo.nitro.notifications.NotificationsModule` as a `NitroActivityInitializer` on Android.

## Quick start (native API)

```ts
import {
  addNotificationReceivedListener,
  addNotificationResponseReceivedListener,
  clearLastNotificationResponse,
  getDevicePushTokenAsync,
  getLastNotificationResponse,
  getPermissionsAsync,
  NotificationChannelImportance,
  requestPermissionsAsync,
  scheduleLocalNotification,
  setForegroundBehavior,
  setNotificationChannelAsync,
} from 'nitro-notifications'

setForegroundBehavior({
  shouldShowBanner: true,
  shouldShowList: true,
  shouldPlaySound: true,
  shouldSetBadge: false,
})

await setNotificationChannelAsync({
  id: 'default',
  name: 'Default',
  importance: NotificationChannelImportance.MAX,
  lightColor: '#E5654C',
})

const current = await getPermissionsAsync()
const permission = current.granted ? current : await requestPermissionsAsync()

if (permission.granted) {
  const token = await getDevicePushTokenAsync()
  console.log(token.type, token.data)
}

const receivedSub = addNotificationReceivedListener((notification) => {
  console.log('Received:', notification.request.content.title)
})

const responseSub = addNotificationResponseReceivedListener((response) => {
  console.log('Tapped:', response.notification.request.content.data)
  clearLastNotificationResponse()
})

const coldStartTap = getLastNotificationResponse()
if (coldStartTap) {
  console.log('Launched from notification:', coldStartTap.notification.request.identifier)
  clearLastNotificationResponse()
}

await scheduleLocalNotification({
  title: 'Reminder',
  body: 'Local notification after 5 seconds.',
  data: { route: '/tasks' },
  delaySeconds: 5,
})

receivedSub.remove()
responseSub.remove()
```

## Drop-in `expo-notifications` adapter

Import from `nitro-notifications/expo-compat` (or alias `expo-notifications` to `nitro-notifications/expo-compat` in your app's module resolution):

```ts
import * as Notifications from 'nitro-notifications/expo-compat'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
})

await Notifications.setNotificationChannelAsync('default', {
  name: 'Default',
  importance: Notifications.AndroidImportance.MAX,
  lightColor: '#E5654C',
})

const permission = await Notifications.requestPermissionsAsync()
if (
  permission.granted ||
  permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
) {
  const expoToken = await Notifications.getExpoPushTokenAsync({
    projectId: 'your-eas-project-id',
  })
  console.log(expoToken.data)
}
```

### Configuring Expo token exchange defaults

`getExpoPushTokenAsync` acquires the native APNs or FCM device token and exchanges it with `https://exp.host/--/api/v2/push/getExpoPushToken`. You can supply app-wide defaults once at startup:

```ts
import { configureExpoCompat } from 'nitro-notifications/expo-compat'

configureExpoCompat({
  applicationId: 'com.example.app',
  getDeviceId: () => getStableInstallationId(),
  development: __DEV__,
})
```

## iOS setup (APNs and cold-start taps)

`NitroNotifications` compiles with Swift C++ interoperability enabled, so your iOS app target cannot `import NitroNotifications` directly. Instead, forward APNs callbacks through `NotificationCenter` in `AppDelegate.swift`:

```swift
import NitroUIApp
import NitroUIRuntime
import UIKit

@main
final class AppDelegate: NitroUIAppDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    nitroUIRegisterAppModules()
    // Install UNUserNotificationCenterDelegate before launch finishes to capture cold-start taps.
    (NSClassFromString("NitroNotificationsBootstrap") as? NSObject.Type)?
      .perform(Selector(("install")))
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func application(
    _ application: UIApplication,
    didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
  ) {
    Thread.main.threadDictionary["NitroNotifications.deviceToken"] = deviceToken
    NotificationCenter.default.post(
      name: Notification.Name("NitroNotifications.didRegisterToken"),
      object: nil,
      userInfo: ["deviceToken": deviceToken]
    )
  }

  func application(
    _ application: UIApplication,
    didFailToRegisterForRemoteNotificationsWithError error: Error
  ) {
    NotificationCenter.default.post(
      name: Notification.Name("NitroNotifications.didFailToRegisterToken"),
      object: nil,
      userInfo: ["error": error]
    )
  }

  func application(
    _ application: UIApplication,
    didReceiveRemoteNotification userInfo: [AnyHashable: Any],
    fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
  ) {
    NotificationCenter.default.post(
      name: Notification.Name("NitroNotifications.didReceiveRemoteNotification"),
      object: nil,
      userInfo: ["userInfo": userInfo]
    )
    completionHandler(.noData)
  }
}
```

If you prefer a typed wrapper instead of writing the `NotificationCenter` calls inline, copy `ios-bridge/NitroNotificationsAppDelegateBridge.swift` into your Xcode app target and call its static methods from `AppDelegate` and `SceneDelegate`.

Also enable the **Push Notifications** capability in Signing & Capabilities in Xcode.

## Android setup

### Runtime permission (Android 13 / API 33+)

Add `POST_NOTIFICATIONS` to `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

`NotificationsModule` registers an `ActivityResultContracts.RequestPermission` launcher inside `NitroActivityInitializer.onCreate` before the Activity reaches `STARTED`, and automatically captures notification tap intents on cold start and via `addOnNewIntentListener`.

### Optional Firebase Cloud Messaging (FCM)

This package intentionally does **not** depend on Firebase Messaging at compile time, so apps without `google-services.json` build and run cleanly. When Firebase Messaging is not linked or initialized, `getDevicePushTokenAsync()` rejects with a structured `FCM_NOT_CONFIGURED` error.

To enable Android push tokens in a host app:

1. Add `google-services.json` to `android/app/` and apply the `com.google.gms.google-services` Gradle plugin.
2. Add `implementation("com.google.firebase:firebase-messaging:24.1.0")` to `android/app/build.gradle.kts`.
3. Optionally forward foreground messages and token refreshes from your `FirebaseMessagingService` to `NotificationsModule`:

```kotlin
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.margelo.nitro.notifications.NotificationsModule

class AppMessagingService : FirebaseMessagingService() {
  override fun onMessageReceived(message: RemoteMessage) {
    NotificationsModule.handleRemoteMessage(
      id = message.messageId ?: "",
      title = message.notification?.title,
      body = message.notification?.body,
      data = message.data,
      channelId = message.notification?.channelId,
    )
  }

  override fun onNewToken(token: String) {
    NotificationsModule.handleNewPushToken(token)
  }
}
```

## API summary

| Function | Description |
| --- | --- |
| `getPermissionsAsync()` | Reads OS notification permission state (`granted`, `denied`, `undetermined`, `iosStatus`). |
| `requestPermissionsAsync(options?)` | Prompts for OS notification permissions (`alert`, `badge`, `sound`, `provisional`). |
| `getDevicePushTokenAsync()` | Registers with APNs (iOS) or FCM (Android) and returns `{ type, data }`. |
| `setForegroundBehavior(behavior)` | Controls foreground banner, list, sound, and badge presentation. |
| `addNotificationReceivedListener(cb)` | Subscribes to notifications arriving while the app runs. |
| `addNotificationResponseReceivedListener(cb)` | Subscribes to notification tap and action responses. |
| `addDevicePushTokenListener(cb)` | Subscribes to native APNs/FCM token refresh events. |
| `getLastNotificationResponse()` | Synchronously reads the most recent tap response (including cold-start taps). |
| `clearLastNotificationResponse()` | Clears the cached last tap response so it is not replayed. |
| `scheduleLocalNotification(options)` | Schedules an immediate or delayed local notification. |
| `cancelScheduledNotification(id)` | Cancels a scheduled notification by ID. |
| `cancelAllScheduledNotifications()` | Cancels all pending scheduled notifications. |
| `dismissAllNotifications()` | Clears all delivered notifications from the tray. |
| `getBadgeCountAsync()` | Reads the current app icon badge count. |
| `setBadgeCountAsync(count)` | Updates the app icon badge count. |
| `setNotificationChannelAsync(config)` | Creates or updates an Android notification channel (no-op on iOS). |
| `deleteNotificationChannelAsync(id)` | Deletes an Android notification channel (no-op on iOS). |
| `getNotificationChannelsAsync()` | Lists configured Android notification channels (`[]` on iOS). |

package com.margelo.nitro.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.Promise
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Proxy
import java.util.UUID

/** Native Android implementation of the `Notifications` HybridObject. */
class HybridNotifications : HybridNotificationsSpec() {
  override fun getPermissions(): Promise<NotificationPermissionState> {
    return try {
      val context = NotificationsModule.requireContext()
      Promise.resolved(computePermissionState(context))
    } catch (error: Throwable) {
      Promise.rejected(error)
    }
  }

  override fun requestPermissions(
    alert: Boolean,
    badge: Boolean,
    sound: Boolean,
    provisional: Boolean,
  ): Promise<NotificationPermissionState> {
    val context = try {
      NotificationsModule.requireContext()
    } catch (error: Throwable) {
      return Promise.rejected(error)
    }

    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
      return Promise.resolved(computePermissionState(context))
    }

    val current = computePermissionState(context)
    if (current.granted) {
      return Promise.resolved(current)
    }

    NotificationsModule.markAskedPostNotifications(context)
    val promise = Promise<NotificationPermissionState>()
    NotificationsModule.requestPostNotificationsPermission { _ ->
      promise.resolve(computePermissionState(context))
    }
    return promise
  }

  override fun getDevicePushToken(): Promise<DevicePushToken> {
    return fetchFcmTokenViaReflection()
  }

  override fun setForegroundBehavior(
    shouldShowBanner: Boolean,
    shouldShowList: Boolean,
    shouldPlaySound: Boolean,
    shouldSetBadge: Boolean,
  ) {
    NotificationsModule.setForegroundBehavior(
      shouldShowBanner = shouldShowBanner,
      shouldShowList = shouldShowList,
      shouldPlaySound = shouldPlaySound,
      shouldSetBadge = shouldSetBadge,
    )
  }

  override fun setOnNotificationReceived(callback: Callback<(notificationJson: String) -> Unit>?) {
    NotificationsModule.setOnNotificationReceived(callback)
  }

  override fun setOnNotificationResponse(callback: Callback<(responseJson: String) -> Unit>?) {
    NotificationsModule.setOnNotificationResponse(callback)
  }

  override fun setOnDevicePushToken(callback: Callback<(tokenJson: String) -> Unit>?) {
    NotificationsModule.setOnDevicePushToken(callback)
  }

  override fun getLastNotificationResponse(): String? {
    return NotificationsModule.getLastNotificationResponse()
  }

  override fun clearLastNotificationResponse() {
    NotificationsModule.clearLastNotificationResponse()
  }

  override fun scheduleLocalNotification(
    id: String,
    title: String,
    body: String,
    dataJson: String,
    channelId: String?,
    delaySeconds: Double,
    sound: Boolean,
    badge: Double?,
  ): Promise<String> {
    val context = try {
      NotificationsModule.requireContext()
    } catch (error: Throwable) {
      return Promise.rejected(error)
    }

    val resolvedId = id.ifBlank { UUID.randomUUID().toString() }
    val resolvedChannelId = channelId?.takeIf { it.isNotBlank() } ?: NotificationsModule.DEFAULT_CHANNEL_ID
    NotificationsModule.ensureChannelIfDefault(context, resolvedChannelId)
    val badgeInt = badge?.toInt()?.coerceAtLeast(0)

    // Cancel any existing pending notification with the same ID.
    NotificationsModule.scheduledRunnables.remove(resolvedId)?.let { existing ->
      NotificationsModule.cancelOnMain(existing)
    }

    if (delaySeconds <= 0.0) {
      NotificationsModule.postNotificationNow(
        context = context,
        id = resolvedId,
        title = title,
        body = body,
        dataJson = dataJson,
        channelId = resolvedChannelId,
        sound = sound,
        badge = badgeInt,
        emitToJs = true,
      )
      return Promise.resolved(resolvedId)
    }

    val delayMs = (delaySeconds * 1000.0).toLong().coerceAtLeast(1L)
    val runnable = Runnable {
      NotificationsModule.scheduledRunnables.remove(resolvedId)
      NotificationsModule.postNotificationNow(
        context = context,
        id = resolvedId,
        title = title,
        body = body,
        dataJson = dataJson,
        channelId = resolvedChannelId,
        sound = sound,
        badge = badgeInt,
        emitToJs = true,
      )
    }
    NotificationsModule.scheduledRunnables[resolvedId] = runnable
    NotificationsModule.scheduleOnMain(delayMs, runnable)
    return Promise.resolved(resolvedId)
  }

  override fun cancelScheduledNotification(id: String): Promise<Unit> {
    NotificationsModule.scheduledRunnables.remove(id)?.let { runnable ->
      NotificationsModule.cancelOnMain(runnable)
    }
    val context = try {
      NotificationsModule.requireContext()
    } catch (_: Throwable) {
      return Promise.resolved(Unit)
    }
    NotificationManagerCompat.from(context).cancel(id, NotificationsModule.stableNotificationIntId(id))
    return Promise.resolved(Unit)
  }

  override fun cancelAllScheduledNotifications(): Promise<Unit> {
    val entries = NotificationsModule.scheduledRunnables.entries.toList()
    NotificationsModule.scheduledRunnables.clear()
    for ((_, runnable) in entries) {
      NotificationsModule.cancelOnMain(runnable)
    }
    return Promise.resolved(Unit)
  }

  override fun dismissAllNotifications(): Promise<Unit> {
    val context = try {
      NotificationsModule.requireContext()
    } catch (error: Throwable) {
      return Promise.rejected(error)
    }
    NotificationManagerCompat.from(context).cancelAll()
    return Promise.resolved(Unit)
  }

  override fun getBadgeCount(): Promise<Double> {
    val stored = NotificationsModule.badgeCount.get()
    if (stored >= 0) {
      return Promise.resolved(stored.toDouble())
    }
    val context = try {
      NotificationsModule.requireContext()
    } catch (_: Throwable) {
      return Promise.resolved(0.0)
    }
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    val active = runCatching { manager?.activeNotifications?.size ?: 0 }.getOrDefault(0)
    return Promise.resolved(active.toDouble())
  }

  override fun setBadgeCount(count: Double): Promise<Boolean> {
    val normalized = count.toInt().coerceAtLeast(0)
    NotificationsModule.badgeCount.set(normalized)
    return Promise.resolved(true)
  }

  override fun setNotificationChannel(
    id: String,
    name: String,
    importance: Double,
    description: String?,
    showBadge: Boolean,
    enableVibrate: Boolean,
    enableLights: Boolean,
    lightColor: String?,
    sound: String?,
  ): Promise<Unit> {
    val context = try {
      NotificationsModule.requireContext()
    } catch (error: Throwable) {
      return Promise.rejected(error)
    }

    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return Promise.rejected(IllegalStateException("NotificationManager is unavailable."))

    val resolvedImportance = resolveAndroidImportance(importance.toInt())
    val channel = NotificationChannel(id, name, resolvedImportance).apply {
      this.description = description
      setShowBadge(showBadge)
      enableVibration(enableVibrate)
      enableLights(enableLights)
      NotificationPayloadBuilder.parseColorOrNull(lightColor)?.let { color ->
        this.lightColor = color
      }
      applySound(context, this, sound)
    }

    manager.createNotificationChannel(channel)
    return Promise.resolved(Unit)
  }

  override fun deleteNotificationChannel(id: String): Promise<Unit> {
    val context = try {
      NotificationsModule.requireContext()
    } catch (error: Throwable) {
      return Promise.rejected(error)
    }
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return Promise.rejected(IllegalStateException("NotificationManager is unavailable."))
    manager.deleteNotificationChannel(id)
    return Promise.resolved(Unit)
  }

  override fun getNotificationChannels(): Promise<String> {
    val context = try {
      NotificationsModule.requireContext()
    } catch (error: Throwable) {
      return Promise.rejected(error)
    }
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return Promise.resolved("[]")
    val channels = manager.notificationChannels ?: emptyList()
    return Promise.resolved(NotificationPayloadBuilder.serializeChannels(channels))
  }

  // MARK: - Helpers

  private fun computePermissionState(context: Context): NotificationPermissionState {
    val notificationsEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled()

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val hasRuntimePermission =
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
          PackageManager.PERMISSION_GRANTED

      if (hasRuntimePermission && notificationsEnabled) {
        return NotificationPermissionState(
          status = NotificationPermissionStatus.GRANTED,
          granted = true,
          canAskAgain = true,
          iosStatus = -1.0,
        )
      }

      if (hasRuntimePermission && !notificationsEnabled) {
        // User turned off notifications in Android app settings.
        return NotificationPermissionState(
          status = NotificationPermissionStatus.DENIED,
          granted = false,
          canAskAgain = false,
          iosStatus = -1.0,
        )
      }

      val askedBefore = NotificationsModule.hasAskedPostNotifications(context)
      val activity = NotificationsModule.currentActivity()
      val shouldShowRationale =
        activity != null &&
          ActivityCompat.shouldShowRequestPermissionRationale(
            activity,
            Manifest.permission.POST_NOTIFICATIONS,
          )

      return if (!askedBefore) {
        NotificationPermissionState(
          status = NotificationPermissionStatus.UNDETERMINED,
          granted = false,
          canAskAgain = true,
          iosStatus = -1.0,
        )
      } else {
        NotificationPermissionState(
          status = NotificationPermissionStatus.DENIED,
          granted = false,
          canAskAgain = shouldShowRationale,
          iosStatus = -1.0,
        )
      }
    }

    return if (notificationsEnabled) {
      NotificationPermissionState(
        status = NotificationPermissionStatus.GRANTED,
        granted = true,
        canAskAgain = true,
        iosStatus = -1.0,
      )
    } else {
      NotificationPermissionState(
        status = NotificationPermissionStatus.DENIED,
        granted = false,
        canAskAgain = false,
        iosStatus = -1.0,
      )
    }
  }

  private fun resolveAndroidImportance(value: Int): Int {
    return when {
      value <= NotificationManager.IMPORTANCE_NONE && value >= 0 -> NotificationManager.IMPORTANCE_NONE
      value == NotificationManager.IMPORTANCE_MIN -> NotificationManager.IMPORTANCE_MIN
      value == NotificationManager.IMPORTANCE_LOW -> NotificationManager.IMPORTANCE_LOW
      value == NotificationManager.IMPORTANCE_DEFAULT -> NotificationManager.IMPORTANCE_DEFAULT
      value == NotificationManager.IMPORTANCE_HIGH -> NotificationManager.IMPORTANCE_HIGH
      value >= NotificationManager.IMPORTANCE_MAX -> NotificationManager.IMPORTANCE_MAX
      else -> NotificationManager.IMPORTANCE_DEFAULT
    }
  }

  private fun applySound(context: Context, channel: NotificationChannel, sound: String?) {
    val audioAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

    when {
      sound == null || sound == "default" -> {
        channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), audioAttributes)
      }
      sound.isBlank() || sound == "none" || sound == "false" -> {
        channel.setSound(null, null)
      }
      sound.contains("://") -> {
        channel.setSound(Uri.parse(sound), audioAttributes)
      }
      else -> {
        val resourceName = sound.substringBeforeLast('.')
        val uri = Uri.parse("android.resource://${context.packageName}/raw/$resourceName")
        channel.setSound(uri, audioAttributes)
      }
    }
  }

  /**
   * Invokes `FirebaseMessaging.getInstance().token` reflectively so apps without Firebase Messaging
   * or `google-services.json` compile and run cleanly, rejecting with a structured `FCM_NOT_CONFIGURED` error.
   */
  private fun fetchFcmTokenViaReflection(): Promise<DevicePushToken> {
    val promise = Promise<DevicePushToken>()
    try {
      val fcmClass = Class.forName("com.google.firebase.messaging.FirebaseMessaging")
      val getInstanceMethod = fcmClass.getMethod("getInstance")
      val fcmInstance = getInstanceMethod.invoke(null)
        ?: throw IllegalStateException("FCM_NOT_CONFIGURED: FirebaseMessaging.getInstance() returned null.")
      val getTokenMethod = fcmClass.getMethod("getToken")
      val task = getTokenMethod.invoke(fcmInstance)
        ?: throw IllegalStateException("FCM_NOT_CONFIGURED: FirebaseMessaging.getToken() returned null.")

      val taskClass = Class.forName("com.google.android.gms.tasks.Task")
      val listenerInterface = Class.forName("com.google.android.gms.tasks.OnCompleteListener")
      val isSuccessfulMethod = taskClass.getMethod("isSuccessful")
      val getResultMethod = taskClass.getMethod("getResult")
      val getExceptionMethod = taskClass.getMethod("getException")

      val listener = Proxy.newProxyInstance(
        listenerInterface.classLoader,
        arrayOf(listenerInterface),
      ) { _, method, args ->
        if (method.name == "onComplete" && args != null && args.isNotEmpty()) {
          val completedTask = args[0]
          try {
            val ok = isSuccessfulMethod.invoke(completedTask) as? Boolean ?: false
            if (ok) {
              val token = getResultMethod.invoke(completedTask) as? String
              if (!token.isNullOrBlank()) {
                promise.resolve(DevicePushToken(type = PushTokenPlatform.ANDROID, data = token))
              } else {
                promise.reject(IllegalStateException("FCM_TOKEN_ERROR: Firebase Messaging returned an empty token."))
              }
            } else {
              val cause = getExceptionMethod.invoke(completedTask) as? Throwable
              promise.reject(
                IllegalStateException(
                  "FCM_TOKEN_ERROR: Failed to obtain FCM registration token: ${cause?.message ?: "unknown error"}",
                  cause,
                ),
              )
            }
          } catch (error: Throwable) {
            promise.reject(error)
          }
        }
        null
      }

      val addOnCompleteListenerMethod = taskClass.getMethod("addOnCompleteListener", listenerInterface)
      addOnCompleteListenerMethod.invoke(task, listener)
    } catch (error: ClassNotFoundException) {
      promise.reject(
        IllegalStateException(
          "FCM_NOT_CONFIGURED: Firebase Messaging is not linked in this Android build. " +
            "Add com.google.firebase:firebase-messaging and google-services.json to enable Android push tokens.",
          error,
        ),
      )
    } catch (error: NoClassDefFoundError) {
      promise.reject(
        IllegalStateException(
          "FCM_NOT_CONFIGURED: Firebase Messaging classes are unavailable in this Android build.",
          error,
        ),
      )
    } catch (error: InvocationTargetException) {
      val cause = error.targetException ?: error
      val message = cause.message ?: ""
      if (cause is IllegalStateException && message.contains("FirebaseApp", ignoreCase = true)) {
        promise.reject(
          IllegalStateException(
            "FCM_NOT_CONFIGURED: Default FirebaseApp is not initialized. Ensure google-services.json is configured.",
            cause,
          ),
        )
      } else {
        promise.reject(
          IllegalStateException("FCM_TOKEN_ERROR: Failed to invoke FirebaseMessaging: $message", cause),
        )
      }
    } catch (error: Throwable) {
      promise.reject(
        IllegalStateException("FCM_NOT_CONFIGURED: ${error.message ?: "Unable to access FirebaseMessaging."}", error),
      )
    }
    return promise
  }

  companion object : HybridNotificationsSpec.Companion {
    override fun constructor(): HybridNotifications = HybridNotifications()
  }
}

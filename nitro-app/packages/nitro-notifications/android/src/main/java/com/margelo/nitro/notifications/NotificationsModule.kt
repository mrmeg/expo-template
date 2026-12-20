package com.margelo.nitro.notifications

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.util.Consumer
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import org.json.JSONObject
import java.lang.ref.WeakReference
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Activity initializer and singleton state holder for `nitro-notifications` on Android.
 *
 * Registered automatically via `package.json` (`nitroUI.android.activityInitializer`).
 */
object NotificationsModule : NitroActivityInitializer {
  const val DEFAULT_CHANNEL_ID = "default"
  const val DEFAULT_CHANNEL_NAME = "Default"

  internal const val EXTRA_NOTIFICATION_TAP = "com.margelo.nitro.notifications.TAP"
  internal const val EXTRA_NOTIFICATION_ID = "com.margelo.nitro.notifications.ID"
  internal const val EXTRA_NOTIFICATION_TITLE = "com.margelo.nitro.notifications.TITLE"
  internal const val EXTRA_NOTIFICATION_BODY = "com.margelo.nitro.notifications.BODY"
  internal const val EXTRA_NOTIFICATION_DATA_JSON = "com.margelo.nitro.notifications.DATA_JSON"
  internal const val EXTRA_NOTIFICATION_ACTION_ID = "com.margelo.nitro.notifications.ACTION_ID"
  internal const val EXTRA_NOTIFICATION_DATE = "com.margelo.nitro.notifications.DATE"
  private const val EXTRA_HANDLED = "com.margelo.nitro.notifications.HANDLED"

  private const val PREFS_NAME = "nitro_notifications_prefs"
  private const val PREF_ASKED_POST_NOTIFICATIONS = "asked_post_notifications"

  internal data class ForegroundBehavior(
    val shouldShowBanner: Boolean = true,
    val shouldShowList: Boolean = true,
    val shouldPlaySound: Boolean = true,
    val shouldSetBadge: Boolean = true,
  )

  private val lock = Any()
  private val mainHandler = Handler(Looper.getMainLooper())
  private val notificationIdCounter = AtomicInteger(1000)

  @Volatile
  private var appContext: Context? = null

  @Volatile
  private var activityRef: WeakReference<NitroActivity>? = null

  @Volatile
  private var permissionLauncher: ActivityResultLauncher<String>? = null

  private val pendingPermissionCallbacks = mutableListOf<(Boolean) -> Unit>()

  @Volatile
  private var foregroundBehavior = ForegroundBehavior()

  @Volatile
  private var onNotificationReceived: Callback<(notificationJson: String) -> Unit>? = null

  @Volatile
  private var onNotificationResponse: Callback<(responseJson: String) -> Unit>? = null

  @Volatile
  private var onDevicePushToken: Callback<(tokenJson: String) -> Unit>? = null

  @Volatile
  private var lastNotificationResponseJson: String? = null

  internal val scheduledRunnables = ConcurrentHashMap<String, Runnable>()
  internal val badgeCount = AtomicInteger(-1)

  private val newIntentListener = Consumer<Intent> { intent ->
    handleNewIntent(intent)
  }

  override fun onCreate(activity: NitroActivity) {
    appContext = activity.applicationContext
    activityRef = WeakReference(activity)

    // Register permission launcher during onCreate (before STARTED/RESUMED) as required by ActivityResult API.
    permissionLauncher = activity.registerForActivityResult(
      ActivityResultContracts.RequestPermission(),
    ) { granted ->
      val callbacks = synchronized(lock) {
        val copy = pendingPermissionCallbacks.toList()
        pendingPermissionCallbacks.clear()
        copy
      }
      for (callback in callbacks) {
        callback(granted)
      }
    }

    activity.removeOnNewIntentListener(newIntentListener)
    activity.addOnNewIntentListener(newIntentListener)

    ensureDefaultChannel(activity.applicationContext)
    captureNotificationIntent(activity.intent)
  }

  /**
   * Captures notification tap payloads delivered via `Activity.onNewIntent(intent)`.
   * Automatically wired through `ComponentActivity.addOnNewIntentListener`, and also callable
   * directly from a host Activity override.
   */
  @JvmStatic
  fun handleNewIntent(intent: Intent?) {
    captureNotificationIntent(intent)
  }

  /**
   * Optional hook for a host app's `FirebaseMessagingService.onMessageReceived`.
   * Emits the notification to JS and displays a local notification when foreground behavior permits.
   */
  @JvmStatic
  fun handleRemoteMessage(
    id: String,
    title: String?,
    body: String?,
    data: Map<String, String>,
    channelId: String? = null,
  ) {
    val context = appContext ?: return
    val resolvedId = id.ifBlank { UUID.randomUUID().toString() }
    val dataObj = JSONObject()
    for ((k, v) in data) {
      dataObj.put(k, v)
    }
    val notificationJson = NotificationPayloadBuilder.buildNotificationJson(
      id = resolvedId,
      title = title,
      subtitle = null,
      body = body,
      data = dataObj,
      triggerType = "push",
    )

    emitNotificationReceived(notificationJson)

    val behavior = foregroundBehavior
    if (behavior.shouldShowBanner || behavior.shouldShowList) {
      val resolvedChannel = channelId?.takeIf { it.isNotBlank() } ?: DEFAULT_CHANNEL_ID
      ensureChannelIfDefault(context, resolvedChannel)
      postNotificationNow(
        context = context,
        id = resolvedId,
        title = title.orEmpty(),
        body = body.orEmpty(),
        dataJson = dataObj.toString(),
        channelId = resolvedChannel,
        sound = behavior.shouldPlaySound,
        badge = null,
        emitToJs = false,
      )
    }
  }

  /**
   * Optional hook for a host app's `FirebaseMessagingService.onNewToken`.
   */
  @JvmStatic
  fun handleNewPushToken(token: String) {
    if (token.isBlank()) return
    val callback = onDevicePushToken ?: return
    val payload = NotificationPayloadBuilder.buildTokenEventJson(token)
    mainHandler.post {
      callback.callAndForget(payload)
    }
  }

  internal fun requireContext(): Context {
    return appContext
      ?: throw IllegalStateException(
        "NotificationsModule has not been initialized. Ensure nitro-notifications is linked and NitroActivity ran onCreate.",
      )
  }

  internal fun currentActivity(): NitroActivity? = activityRef?.get()

  internal fun hasAskedPostNotifications(context: Context): Boolean {
    return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getBoolean(PREF_ASKED_POST_NOTIFICATIONS, false)
  }

  internal fun markAskedPostNotifications(context: Context) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(PREF_ASKED_POST_NOTIFICATIONS, true)
      .apply()
  }

  internal fun requestPostNotificationsPermission(onResult: (Boolean) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
      val context = appContext
      val enabled = context != null && NotificationManagerCompat.from(context).areNotificationsEnabled()
      onResult(enabled)
      return
    }

    val launcher = permissionLauncher
    if (launcher == null) {
      onResult(false)
      return
    }

    val shouldLaunch = synchronized(lock) {
      val first = pendingPermissionCallbacks.isEmpty()
      pendingPermissionCallbacks.add(onResult)
      first
    }

    if (shouldLaunch) {
      mainHandler.post {
        try {
          launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } catch (_: Throwable) {
          val callbacks = synchronized(lock) {
            val copy = pendingPermissionCallbacks.toList()
            pendingPermissionCallbacks.clear()
            copy
          }
          for (cb in callbacks) cb(false)
        }
      }
    }
  }

  internal fun setForegroundBehavior(
    shouldShowBanner: Boolean,
    shouldShowList: Boolean,
    shouldPlaySound: Boolean,
    shouldSetBadge: Boolean,
  ) {
    foregroundBehavior = ForegroundBehavior(
      shouldShowBanner = shouldShowBanner,
      shouldShowList = shouldShowList,
      shouldPlaySound = shouldPlaySound,
      shouldSetBadge = shouldSetBadge,
    )
  }

  internal fun setOnNotificationReceived(callback: Callback<(notificationJson: String) -> Unit>?) {
    onNotificationReceived = callback
  }

  internal fun setOnNotificationResponse(callback: Callback<(responseJson: String) -> Unit>?) {
    onNotificationResponse = callback
  }

  internal fun setOnDevicePushToken(callback: Callback<(tokenJson: String) -> Unit>?) {
    onDevicePushToken = callback
  }

  internal fun getLastNotificationResponse(): String? = lastNotificationResponseJson

  internal fun clearLastNotificationResponse() {
    lastNotificationResponseJson = null
  }

  internal fun emitNotificationReceived(notificationJson: String) {
    val callback = onNotificationReceived ?: return
    mainHandler.post {
      callback.callAndForget(notificationJson)
    }
  }

  internal fun ensureDefaultChannel(context: Context) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (manager.getNotificationChannel(DEFAULT_CHANNEL_ID) == null) {
      val channel = NotificationChannel(
        DEFAULT_CHANNEL_ID,
        DEFAULT_CHANNEL_NAME,
        NotificationManager.IMPORTANCE_DEFAULT,
      )
      manager.createNotificationChannel(channel)
    }
  }

  internal fun ensureChannelIfDefault(context: Context, channelId: String) {
    if (channelId == DEFAULT_CHANNEL_ID) {
      ensureDefaultChannel(context)
    }
  }

  @SuppressLint("MissingPermission")
  internal fun postNotificationNow(
    context: Context,
    id: String,
    title: String,
    body: String,
    dataJson: String,
    channelId: String,
    sound: Boolean,
    badge: Int?,
    emitToJs: Boolean,
  ) {
    val dateMs = System.currentTimeMillis()
    val dataObj = NotificationPayloadBuilder.parseDataJson(dataJson)
    val notificationJson = NotificationPayloadBuilder.buildNotificationJson(
      id = id,
      title = title.ifEmpty { null },
      subtitle = null,
      body = body.ifEmpty { null },
      data = dataObj,
      badge = badge,
      sound = if (sound) "default" else null,
      dateMs = dateMs,
      triggerType = "local",
    )

    if (emitToJs) {
      emitNotificationReceived(notificationJson)
    }

    val hasPostPermission =
      Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
        PackageManager.PERMISSION_GRANTED
    if (!hasPostPermission) {
      return
    }

    val launchIntent = buildTapIntent(
      context = context,
      id = id,
      title = title,
      body = body,
      dataJson = dataObj.toString(),
      dateMs = dateMs,
    )
    val requestCode = stableNotificationIntId(id)
    val pendingIntent = launchIntent?.let { intent ->
      PendingIntent.getActivity(
        context,
        requestCode,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }

    val smallIcon = context.applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_dialog_info

    val builder = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText(body)
      .setAutoCancel(true)
      .setSilent(!sound)

    if (pendingIntent != null) {
      builder.setContentIntent(pendingIntent)
    }
    if (badge != null && badge >= 0) {
      builder.setNumber(badge)
    }

    try {
      NotificationManagerCompat.from(context).notify(id, requestCode, builder.build())
    } catch (_: SecurityException) {
      // Permission was revoked between check and notify.
    }
  }

  internal fun stableNotificationIntId(id: String): Int {
    val hash = id.hashCode()
    return if (hash == 0) notificationIdCounter.incrementAndGet() else hash
  }

  internal fun scheduleOnMain(delayMs: Long, runnable: Runnable) {
    mainHandler.postDelayed(runnable, delayMs)
  }

  internal fun cancelOnMain(runnable: Runnable) {
    mainHandler.removeCallbacks(runnable)
  }

  private fun buildTapIntent(
    context: Context,
    id: String,
    title: String,
    body: String,
    dataJson: String,
    dateMs: Long,
  ): Intent? {
    val baseIntent =
      activityRef?.get()?.let { Intent(context, it::class.java) }
        ?: context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?: return null
    return baseIntent.apply {
      addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      putExtra(EXTRA_NOTIFICATION_TAP, true)
      putExtra(EXTRA_NOTIFICATION_ID, id)
      putExtra(EXTRA_NOTIFICATION_TITLE, title)
      putExtra(EXTRA_NOTIFICATION_BODY, body)
      putExtra(EXTRA_NOTIFICATION_DATA_JSON, dataJson)
      putExtra(EXTRA_NOTIFICATION_ACTION_ID, "default")
      putExtra(EXTRA_NOTIFICATION_DATE, dateMs)
    }
  }

  @Suppress("DEPRECATION")
  private fun captureNotificationIntent(intent: Intent?) {
    if (intent == null) return
    val extras = intent.extras ?: return
    if (extras.getBoolean(EXTRA_HANDLED, false)) return

    val responseJson = if (extras.getBoolean(EXTRA_NOTIFICATION_TAP, false)) {
      val id = extras.getString(EXTRA_NOTIFICATION_ID) ?: UUID.randomUUID().toString()
      val title = extras.getString(EXTRA_NOTIFICATION_TITLE)
      val body = extras.getString(EXTRA_NOTIFICATION_BODY)
      val dataJson = extras.getString(EXTRA_NOTIFICATION_DATA_JSON) ?: "{}"
      val actionId = extras.getString(EXTRA_NOTIFICATION_ACTION_ID) ?: "default"
      val dateMs = extras.getLong(EXTRA_NOTIFICATION_DATE, System.currentTimeMillis())
      val notificationJson = NotificationPayloadBuilder.buildNotificationJson(
        id = id,
        title = title,
        subtitle = null,
        body = body,
        data = NotificationPayloadBuilder.parseDataJson(dataJson),
        dateMs = dateMs,
        triggerType = "local",
      )
      NotificationPayloadBuilder.buildResponseJson(notificationJson, actionIdentifier = actionId)
    } else if (extras.containsKey("google.message_id") || extras.containsKey("gcm.message_id")) {
      // Standard Firebase Cloud Messaging notification tap intent delivered by Android system tray.
      val messageId =
        extras.getString("google.message_id")
          ?: extras.getString("gcm.message_id")
          ?: UUID.randomUUID().toString()
      val data = JSONObject()
      for (key in extras.keySet()) {
        if (key.startsWith("google.") || key.startsWith("gcm.") || key == "from" || key == "collapse_key") {
          continue
        }
        val value = extras.get(key)
        if (value != null) {
          data.put(key, value.toString())
        }
      }
      val notificationJson = NotificationPayloadBuilder.buildNotificationJson(
        id = messageId,
        title = extras.getString("title") ?: extras.getString("gcm.notification.title"),
        subtitle = null,
        body = extras.getString("body") ?: extras.getString("gcm.notification.body"),
        data = data,
        triggerType = "push",
      )
      NotificationPayloadBuilder.buildResponseJson(notificationJson, actionIdentifier = "default")
    } else {
      null
    }

    if (responseJson == null) return
    intent.putExtra(EXTRA_HANDLED, true)
    lastNotificationResponseJson = responseJson

    val callback = onNotificationResponse ?: return
    mainHandler.post {
      callback.callAndForget(responseJson)
    }
  }
}

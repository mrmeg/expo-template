package com.margelo.nitro.notifications

import android.app.NotificationChannel
import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

internal object NotificationPayloadBuilder {
  fun parseDataJson(dataJson: String): JSONObject {
    if (dataJson.isBlank()) return JSONObject()
    return try {
      JSONObject(dataJson)
    } catch (_: Throwable) {
      JSONObject()
    }
  }

  fun buildNotificationJson(
    id: String,
    title: String?,
    subtitle: String?,
    body: String?,
    data: JSONObject,
    badge: Int? = null,
    sound: String? = null,
    categoryIdentifier: String? = null,
    threadIdentifier: String? = null,
    dateMs: Long = System.currentTimeMillis(),
    triggerType: String = "local",
    extraTrigger: JSONObject? = null,
  ): String {
    val content = JSONObject().apply {
      put("title", title ?: JSONObject.NULL)
      put("subtitle", subtitle ?: JSONObject.NULL)
      put("body", body ?: JSONObject.NULL)
      put("data", data)
      put("badge", badge ?: JSONObject.NULL)
      put("sound", sound ?: JSONObject.NULL)
      put("categoryIdentifier", categoryIdentifier ?: JSONObject.NULL)
      put("threadIdentifier", threadIdentifier ?: JSONObject.NULL)
    }

    val trigger = (extraTrigger ?: JSONObject()).apply {
      put("type", triggerType)
    }

    val request = JSONObject().apply {
      put("identifier", id)
      put("content", content)
      put("trigger", trigger)
    }

    return JSONObject().apply {
      put("date", dateMs)
      put("request", request)
    }.toString()
  }

  fun buildResponseJson(
    notificationJson: String,
    actionIdentifier: String = "default",
    userText: String? = null,
  ): String {
    val notificationObj = try {
      JSONObject(notificationJson)
    } catch (_: Throwable) {
      JSONObject()
    }
    return JSONObject().apply {
      put("notification", notificationObj)
      put("actionIdentifier", actionIdentifier.ifBlank { "default" })
      if (userText != null) {
        put("userText", userText)
      }
    }.toString()
  }

  fun buildTokenEventJson(token: String): String {
    return JSONObject().apply {
      put("type", "android")
      put("data", token)
    }.toString()
  }

  fun serializeChannels(channels: List<NotificationChannel>): String {
    val array = JSONArray()
    for (channel in channels) {
      array.put(serializeChannel(channel))
    }
    return array.toString()
  }

  fun serializeChannel(channel: NotificationChannel): JSONObject {
    val vibrationArray = channel.vibrationPattern?.let { pattern ->
      JSONArray().apply {
        for (value in pattern) put(value)
      }
    }

    val soundValue: Any = when (val uri = channel.sound) {
      null -> JSONObject.NULL
      else -> {
        val uriString = uri.toString()
        if (uriString.contains("notification_sound") || uriString.startsWith("content://settings/system/notification_sound")) {
          "default"
        } else {
          "custom"
        }
      }
    }

    val lightColorHex = String.format("#%08X", channel.lightColor)

    return JSONObject().apply {
      put("id", channel.id)
      put("name", channel.name?.toString() ?: "")
      put("importance", channel.importance)
      put("description", channel.description ?: JSONObject.NULL)
      put("showBadge", channel.canShowBadge())
      put("enableVibrate", channel.shouldVibrate())
      put("enableLights", channel.shouldShowLights())
      put("lightColor", lightColorHex)
      put("sound", soundValue)
      put("bypassDnd", channel.canBypassDnd())
      put("lockscreenVisibility", channel.lockscreenVisibility)
      put("vibrationPattern", vibrationArray ?: JSONObject.NULL)
      put("groupId", channel.group ?: JSONObject.NULL)
    }
  }

  fun parseColorOrNull(hex: String?): Int? {
    if (hex.isNullOrBlank()) return null
    return try {
      Color.parseColor(hex.trim())
    } catch (_: Throwable) {
      null
    }
  }
}

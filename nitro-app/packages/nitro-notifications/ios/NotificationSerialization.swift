internal import Foundation
internal import UserNotifications

/// Serializes UserNotifications and APNs payloads into canonical JSON strings shared with JS.
enum NotificationSerialization {
  static func hexToken(from data: Data) -> String {
    return data.map { String(format: "%02.2hhx", $0) }.joined()
  }

  static func serializeNotification(_ notification: UNNotification) -> String {
    let payload = notificationDictionary(from: notification)
    return encodeJSON(payload)
  }

  static func serializeResponse(_ response: UNNotificationResponse) -> String {
    let actionIdentifier: String
    if response.actionIdentifier == UNNotificationDefaultActionIdentifier {
      actionIdentifier = "default"
    } else {
      actionIdentifier = response.actionIdentifier
    }

    var payload: [String: Any] = [
      "notification": notificationDictionary(from: response.notification),
      "actionIdentifier": actionIdentifier,
    ]
    if let textResponse = response as? UNTextInputNotificationResponse {
      payload["userText"] = textResponse.userText
    }
    return encodeJSON(payload)
  }

  static func serializeRemoteNotification(userInfo: [AnyHashable: Any]) -> String {
    let sanitizedUserInfo = sanitizeDictionary(userInfo)
    let aps = sanitizedUserInfo["aps"] as? [String: Any]
    let alert = aps?["alert"]

    var title: Any = NSNull()
    var subtitle: Any = NSNull()
    var body: Any = NSNull()
    if let alertString = alert as? String {
      body = alertString
    } else if let alertDict = alert as? [String: Any] {
      if let t = alertDict["title"] as? String { title = t }
      if let st = alertDict["subtitle"] as? String { subtitle = st }
      if let b = alertDict["body"] as? String { body = b }
    }

    let badge: Any = aps?["badge"] ?? NSNull()
    let sound: Any = aps?["sound"] ?? NSNull()
    let category: Any = aps?["category"] ?? NSNull()
    let threadId: Any = aps?["thread-id"] ?? NSNull()

    var data = sanitizedUserInfo
    data.removeValue(forKey: "aps")

    let identifier =
      (sanitizedUserInfo["notificationId"] as? String)
      ?? (sanitizedUserInfo["id"] as? String)
      ?? UUID().uuidString

    let notification: [String: Any] = [
      "date": Date().timeIntervalSince1970 * 1000.0,
      "request": [
        "identifier": identifier,
        "content": [
          "title": title,
          "subtitle": subtitle,
          "body": body,
          "data": data,
          "badge": badge,
          "sound": sound,
          "categoryIdentifier": category,
          "threadIdentifier": threadId,
        ],
        "trigger": [
          "type": "push",
          "payload": sanitizedUserInfo,
        ],
      ],
    ]
    return encodeJSON(notification)
  }

  static func serializeTokenEvent(token: String) -> String {
    return encodeJSON([
      "type": "ios",
      "data": token,
    ])
  }

  static func parseDataObject(from json: String) -> [AnyHashable: Any] {
    guard !json.isEmpty, let data = json.data(using: .utf8) else {
      return [:]
    }
    guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
      return [:]
    }
    return object
  }

  private static func notificationDictionary(from notification: UNNotification) -> [String: Any] {
    let request = notification.request
    let content = request.content
    let sanitizedUserInfo = sanitizeDictionary(content.userInfo)

    var data = sanitizedUserInfo
    data.removeValue(forKey: "aps")

    let contentDict: [String: Any] = [
      "title": content.title.isEmpty ? NSNull() : content.title,
      "subtitle": content.subtitle.isEmpty ? NSNull() : content.subtitle,
      "body": content.body.isEmpty ? NSNull() : content.body,
      "data": data,
      "badge": content.badge ?? NSNull(),
      "sound": content.sound != nil ? "default" : NSNull(),
      "categoryIdentifier": content.categoryIdentifier.isEmpty ? NSNull() : content.categoryIdentifier,
      "threadIdentifier": content.threadIdentifier.isEmpty ? NSNull() : content.threadIdentifier,
    ]

    let triggerDict: [String: Any]
    if request.trigger is UNPushNotificationTrigger {
      triggerDict = [
        "type": "push",
        "payload": sanitizedUserInfo,
      ]
    } else if let intervalTrigger = request.trigger as? UNTimeIntervalNotificationTrigger {
      triggerDict = [
        "type": "timeInterval",
        "seconds": intervalTrigger.timeInterval,
        "repeats": intervalTrigger.repeats,
      ]
    } else if let calendarTrigger = request.trigger as? UNCalendarNotificationTrigger {
      triggerDict = [
        "type": "calendar",
        "repeats": calendarTrigger.repeats,
      ]
    } else {
      triggerDict = [
        "type": "local",
      ]
    }

    return [
      "date": notification.date.timeIntervalSince1970 * 1000.0,
      "request": [
        "identifier": request.identifier,
        "content": contentDict,
        "trigger": triggerDict,
      ],
    ]
  }

  private static func sanitizeDictionary(_ input: [AnyHashable: Any]) -> [String: Any] {
    var result: [String: Any] = [:]
    for (rawKey, rawValue) in input {
      let key = String(describing: rawKey)
      result[key] = sanitizeValue(rawValue)
    }
    return result
  }

  private static func sanitizeValue(_ value: Any) -> Any {
    switch value {
    case let string as String:
      return string
    case let number as NSNumber:
      if number.doubleValue.isNaN || number.doubleValue.isInfinite {
        return NSNull()
      }
      return number
    case let bool as Bool:
      return bool
    case let date as Date:
      return date.timeIntervalSince1970 * 1000.0
    case let url as URL:
      return url.absoluteString
    case let data as Data:
      return data.base64EncodedString()
    case let dict as [AnyHashable: Any]:
      return sanitizeDictionary(dict)
    case let array as [Any]:
      return array.map { sanitizeValue($0) }
    case is NSNull:
      return NSNull()
    default:
      return String(describing: value)
    }
  }

  private static func encodeJSON(_ object: Any) -> String {
    guard JSONSerialization.isValidJSONObject(object),
      let data = try? JSONSerialization.data(withJSONObject: object, options: []),
      let string = String(data: data, encoding: .utf8)
    else {
      return "{}"
    }
    return string
  }
}

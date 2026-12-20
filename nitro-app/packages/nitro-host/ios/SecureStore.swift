internal import Foundation
internal import NitroModules
internal import Security

/// Generic-password items in the app's Keychain, readable after the first unlock and kept on this device.
enum SecureStore {
  static let queue = DispatchQueue(label: "app.host.securestore")
  private static let service = (Bundle.main.bundleIdentifier ?? "app") + ".host.securestore"

  private static func query(_ key: String) -> [String: Any] {
    return [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: key,
    ]
  }

  static func get(key: String) throws -> String? {
    var request = query(key)
    request[kSecReturnData as String] = true
    request[kSecMatchLimit as String] = kSecMatchLimitOne
    var result: AnyObject?
    let status = SecItemCopyMatching(request as CFDictionary, &result)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = result as? Data else { throw error(status, "read") }
    return String(data: data, encoding: .utf8)
  }

  static func set(key: String, value: String) throws {
    let data = Data(value.utf8)
    let attributes: [String: Any] = [
      kSecValueData as String: data,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    ]
    let status = SecItemUpdate(query(key) as CFDictionary, attributes as CFDictionary)
    if status == errSecItemNotFound {
      var item = query(key)
      item.merge(attributes) { _, new in new }
      let added = SecItemAdd(item as CFDictionary, nil)
      guard added == errSecSuccess else { throw error(added, "write") }
      return
    }
    guard status == errSecSuccess else { throw error(status, "write") }
  }

  static func remove(key: String) throws {
    let status = SecItemDelete(query(key) as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw error(status, "delete") }
  }

  private static func error(_ status: OSStatus, _ operation: String) -> Error {
    let message = SecCopyErrorMessageString(status, nil) as String? ?? "OSStatus \(status)"
    return RuntimeError("Keychain \(operation) failed: \(message)")
  }
}

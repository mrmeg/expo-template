internal import Foundation
internal import NitroModules

/// Resolves app-level media URIs (`bundled-media:<name>`, `file://`, `http(s)://`, or plain paths).
enum MediaSourceResolver {
  static let bundledPrefix = "bundled-media:"

  static func resolveURL(_ uri: String) throws -> URL {
    let trimmed = uri.trimmingCharacters(in: .whitespacesAndNewlines)
    guard trimmed.isEmpty == false else {
      throw RuntimeError("Empty media URI.")
    }
    if trimmed.hasPrefix(bundledPrefix) {
      let name = String(trimmed.dropFirst(bundledPrefix.count))
      let candidate = Bundle.main.bundleURL.appendingPathComponent("media").appendingPathComponent(name)
      if FileManager.default.fileExists(atPath: candidate.path) {
        return candidate
      }
      if let direct = Bundle.main.url(forResource: name, withExtension: nil) {
        return direct
      }
      throw RuntimeError("Bundled media asset not found: \(name)")
    }
    if trimmed.hasPrefix("/") {
      return URL(fileURLWithPath: trimmed)
    }
    if let url = URL(string: trimmed), url.scheme != nil {
      return url
    }
    return URL(fileURLWithPath: trimmed)
  }

  static func resolveLocalFileURL(_ uri: String) throws -> URL {
    let url = try resolveURL(uri)
    guard url.isFileURL else {
      throw RuntimeError("Expected a local file URI, got: \(uri)")
    }
    return url
  }

  static func parseHeaders(_ headersJson: String?) -> [String: String] {
    guard let json = headersJson, json.isEmpty == false, let data = json.data(using: .utf8) else {
      return [:]
    }
    guard let dict = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
      return [:]
    }
    var result: [String: String] = [:]
    for (key, value) in dict {
      if let str = value as? String {
        result[key] = str
      }
    }
    return result
  }
}

internal import Foundation

/// Captures uncaught Objective-C / NSException crashes to `Caches/nitro_host_last_crash.json`
/// while chaining any previously installed uncaught exception handler.
enum CrashHandler {
  private static let fileName = "nitro_host_last_crash.json"
  private static var installed = false
  private static var previousHandler: (@convention(c) (NSException) -> Void)?

  private static var reportURL: URL {
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    return base.appendingPathComponent(fileName)
  }

  static func install() {
    guard !installed else { return }
    installed = true
    previousHandler = NSGetUncaughtExceptionHandler()
    NSSetUncaughtExceptionHandler { exception in
      CrashHandler.write(exception: exception)
      CrashHandler.previousHandler?(exception)
    }
  }

  static func getPendingReport() -> String? {
    let url = reportURL
    guard FileManager.default.fileExists(atPath: url.path) else { return nil }
    guard let text = try? String(contentsOf: url, encoding: .utf8), !text.isEmpty else { return nil }
    return text
  }

  static func clearPendingReport() {
    let url = reportURL
    if FileManager.default.fileExists(atPath: url.path) {
      try? FileManager.default.removeItem(at: url)
    }
  }

  private static func write(exception: NSException) {
    let payload: [String: Any] = [
      "platform": "ios",
      "name": exception.name.rawValue,
      "reason": exception.reason ?? "",
      "stack": exception.callStackSymbols.joined(separator: "\n"),
      "timestamp": Int64(Date().timeIntervalSince1970 * 1000),
    ]
    guard let data = try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys]) else { return }
    try? data.write(to: reportURL, options: .atomic)
  }
}

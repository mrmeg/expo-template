internal import Foundation
internal import NitroModules

enum FileOps {
  static let queue = DispatchQueue(label: "com.mrmeg.host.fileops", qos: .userInitiated)

  static var cacheDirectory: String {
    let url = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    return url.absoluteString
  }

  static var documentDirectory: String {
    let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    return url.absoluteString
  }

  static func cacheSubdirectory(_ name: String) throws -> URL {
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    let dir = base.appendingPathComponent(name, isDirectory: true)
    if FileManager.default.fileExists(atPath: dir.path) == false {
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }
    return dir
  }

  static func stat(uri: String) -> FileStat {
    guard let url = try? MediaSourceResolver.resolveLocalFileURL(uri) else {
      return FileStat(exists: false, size: 0, isDirectory: false)
    }
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDir) else {
      return FileStat(exists: false, size: 0, isDirectory: false)
    }
    if isDir.boolValue {
      return FileStat(exists: true, size: 0, isDirectory: true)
    }
    let attrs = try? FileManager.default.attributesOfItem(atPath: url.path)
    let size = (attrs?[.size] as? NSNumber)?.doubleValue ?? 0
    return FileStat(exists: true, size: size, isDirectory: false)
  }

  static func readBase64(uri: String) throws -> String {
    let url = try MediaSourceResolver.resolveLocalFileURL(uri)
    let data = try Data(contentsOf: url)
    return data.base64EncodedString()
  }

  static func writeBase64(uri: String, base64: String) throws {
    guard let data = Data(base64Encoded: base64, options: .ignoreUnknownCharacters) else {
      throw RuntimeError("Invalid base64 data.")
    }
    let url = try MediaSourceResolver.resolveLocalFileURL(uri)
    let parent = url.deletingLastPathComponent()
    if FileManager.default.fileExists(atPath: parent.path) == false {
      try FileManager.default.createDirectory(at: parent, withIntermediateDirectories: true)
    }
    try data.write(to: url, options: .atomic)
  }

  static func delete(uri: String) {
    guard let url = try? MediaSourceResolver.resolveLocalFileURL(uri) else { return }
    try? FileManager.default.removeItem(at: url)
  }
}

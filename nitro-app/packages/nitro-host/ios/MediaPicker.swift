internal import AVFoundation
internal import CoreMedia
internal import Foundation
internal import ImageIO
internal import NitroModules
internal import PhotosUI
internal import UIKit
internal import UniformTypeIdentifiers

/// Presents `PHPickerViewController`, copies selected assets into the app cache,
/// and returns display-oriented dimensions, MIME type, file size, duration, and EXIF JSON.
final class MediaPicker: NSObject, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  private static var active: MediaPicker?
  private static let workQueue = DispatchQueue(label: "com.mrmeg.host.mediapicker", qos: .userInitiated)

  private let mediaTypes: String
  private var completion: ((Result<MediaPickerResult, Error>) -> Void)?

  private init(mediaTypes: String, completion: @escaping (Result<MediaPickerResult, Error>) -> Void) {
    self.mediaTypes = mediaTypes
    self.completion = completion
    super.init()
  }

  static func present(_ options: MediaPickerOptions, completion: @escaping (Result<MediaPickerResult, Error>) -> Void) {
    guard active == nil else {
      completion(.failure(RuntimeError("A media picker is already open.")))
      return
    }
    guard let presenter = topViewController() else {
      completion(.failure(RuntimeError("pickMedia found no view controller to present from.")))
      return
    }

    var config = PHPickerConfiguration(photoLibrary: .shared())
    switch options.mediaTypes.lowercased() {
    case "images":
      config.filter = .images
    case "videos":
      config.filter = .videos
    default:
      config.filter = .any(of: [.images, .videos])
    }
    config.selectionLimit = options.allowsMultipleSelection ? max(0, Int(options.selectionLimit)) : 1
    config.selection = options.orderedSelection ? .ordered : .default
    config.preferredAssetRepresentationMode = .current

    let picker = PHPickerViewController(configuration: config)
    let session = MediaPicker(mediaTypes: options.mediaTypes.lowercased(), completion: completion)
    active = session
    picker.delegate = session
    picker.presentationController?.delegate = session
    presenter.present(picker, animated: true)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    finish(.success(MediaPickerResult(canceled: true, assets: [])))
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    if results.isEmpty {
      finish(.success(MediaPickerResult(canceled: true, assets: [])))
      return
    }

    let group = DispatchGroup()
    let lock = NSLock()
    var items = [PickedMediaItem?](repeating: nil, count: results.count)
    var firstError: Error?

    for (index, result) in results.enumerated() {
      group.enter()
      loadPickedItem(result.itemProvider, index: index, preferVideo: mediaTypes == "videos") { outcome in
        lock.lock()
        switch outcome {
        case .success(let item):
          items[index] = item
        case .failure(let error):
          if firstError == nil { firstError = error }
        }
        lock.unlock()
        group.leave()
      }
    }

    group.notify(queue: .main) { [weak self] in
      let resolved = items.compactMap { $0 }
      if resolved.isEmpty, let error = firstError {
        self?.finish(.failure(error))
      } else {
        self?.finish(.success(MediaPickerResult(canceled: false, assets: resolved)))
      }
    }
  }

  private func finish(_ result: Result<MediaPickerResult, Error>) {
    guard let callback = completion else { return }
    completion = nil
    if MediaPicker.active === self {
      MediaPicker.active = nil
    }
    callback(result)
  }

  private func loadPickedItem(
    _ provider: NSItemProvider,
    index: Int,
    preferVideo: Bool,
    completion: @escaping (Result<PickedMediaItem, Error>) -> Void
  ) {
    let hasVideo = provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier)
    let hasImage = provider.hasItemConformingToTypeIdentifier(UTType.image.identifier)
    let isVideo = preferVideo ? hasVideo : (hasVideo && !hasImage)
    let typeId = isVideo ? UTType.movie.identifier : UTType.image.identifier

    provider.loadFileRepresentation(forTypeIdentifier: typeId) { tempURL, error in
      if let error {
        completion(.failure(error))
        return
      }
      guard let tempURL else {
        completion(.failure(RuntimeError("Picker returned no file for selected item.")))
        return
      }

      do {
        let dir = try FileOps.cacheSubdirectory("host-media-picker")
        let ext = Self.fileExtension(for: tempURL, provider: provider, isVideo: isVideo)
        let rawName = provider.suggestedName?.trimmingCharacters(in: .whitespacesAndNewlines)
        let baseName = (rawName?.isEmpty == false ? rawName! : "asset-\(index + 1)")
          .replacingOccurrences(of: "/", with: "_")
        let fileName = baseName.lowercased().hasSuffix(".\(ext.lowercased())") ? baseName : "\(baseName).\(ext)"
        let destURL = dir.appendingPathComponent("\(UUID().uuidString)-\(fileName)")
        try FileManager.default.copyItem(at: tempURL, to: destURL)

        MediaPicker.workQueue.async {
          let item = Self.buildPickedItem(destURL: destURL, fileName: fileName, ext: ext, isVideo: isVideo)
          completion(.success(item))
        }
      } catch {
        completion(.failure(error))
      }
    }
  }

  private static func fileExtension(for url: URL, provider: NSItemProvider, isVideo: Bool) -> String {
    let fromUrl = url.pathExtension
    if fromUrl.isEmpty == false { return fromUrl.lowercased() }
    for identifier in provider.registeredTypeIdentifiers {
      if let utType = UTType(identifier), let ext = utType.preferredFilenameExtension {
        return ext.lowercased()
      }
    }
    return isVideo ? "mp4" : "jpg"
  }

  private static func mimeType(forExtension ext: String, isVideo: Bool) -> String {
    if let utType = UTType(filenameExtension: ext), let mime = utType.preferredMIMEType {
      return mime
    }
    switch ext.lowercased() {
    case "heic": return "image/heic"
    case "heif": return "image/heif"
    case "jpg", "jpeg": return "image/jpeg"
    case "png": return "image/png"
    case "webp": return "image/webp"
    case "gif": return "image/gif"
    case "mov": return "video/quicktime"
    case "mp4", "m4v": return "video/mp4"
    default: return isVideo ? "video/mp4" : "image/jpeg"
    }
  }

  private static func buildPickedItem(destURL: URL, fileName: String, ext: String, isVideo: Bool) -> PickedMediaItem {
    let attrs = try? FileManager.default.attributesOfItem(atPath: destURL.path)
    let fileSize = (attrs?[.size] as? NSNumber)?.doubleValue ?? 0
    let mime = mimeType(forExtension: ext, isVideo: isVideo)

    if isVideo {
      let asset = AVURLAsset(url: destURL)
      let durationSec = CMTimeGetSeconds(asset.duration)
      let durationMs: Double? = durationSec.isFinite && durationSec > 0 ? durationSec * 1000.0 : nil
      var width = 0.0
      var height = 0.0
      if let track = asset.tracks(withMediaType: .video).first {
        let transformed = track.naturalSize.applying(track.preferredTransform)
        width = abs(Double(transformed.width))
        height = abs(Double(transformed.height))
      }
      return PickedMediaItem(
        uri: destURL.absoluteString,
        type: "video",
        fileName: fileName,
        mimeType: mime,
        fileSize: fileSize,
        width: width,
        height: height,
        duration: durationMs,
        exifJson: nil
      )
    }

    let (width, height, exifJson) = readImageMetadata(url: destURL)
    return PickedMediaItem(
      uri: destURL.absoluteString,
      type: "image",
      fileName: fileName,
      mimeType: mime,
      fileSize: fileSize,
      width: width,
      height: height,
      duration: nil,
      exifJson: exifJson
    )
  }

  private static func readImageMetadata(url: URL) -> (Double, Double, String?) {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] else {
      return (0, 0, nil)
    }
    var width = (props[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue ?? 0
    var height = (props[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue ?? 0
    let tiff = props[kCGImagePropertyTIFFDictionary] as? [CFString: Any]
    let orientation = (props[kCGImagePropertyOrientation] as? NSNumber)?.intValue
      ?? (tiff?[kCGImagePropertyTIFFOrientation] as? NSNumber)?.intValue
      ?? 1
    // Orientations 5..8 transpose width and height.
    if orientation >= 5 && orientation <= 8 {
      swap(&width, &height)
    }

    var flatExif: [String: Any] = [:]
    flatExif["Orientation"] = orientation
    if let exif = props[kCGImagePropertyExifDictionary] as? [CFString: Any] {
      if let v = exif[kCGImagePropertyExifDateTimeOriginal] as? String { flatExif["DateTimeOriginal"] = v }
      if let v = exif[kCGImagePropertyExifDateTimeDigitized] as? String { flatExif["DateTimeDigitized"] = v }
    }
    if let dt = tiff?[kCGImagePropertyTIFFDateTime] as? String {
      flatExif["DateTime"] = dt
    }
    if let gps = props[kCGImagePropertyGPSDictionary] as? [CFString: Any] {
      if let lat = gps[kCGImagePropertyGPSLatitude] as? NSNumber { flatExif["GPSLatitude"] = lat.doubleValue }
      if let latRef = gps[kCGImagePropertyGPSLatitudeRef] as? String { flatExif["GPSLatitudeRef"] = latRef }
      if let lng = gps[kCGImagePropertyGPSLongitude] as? NSNumber { flatExif["GPSLongitude"] = lng.doubleValue }
      if let lngRef = gps[kCGImagePropertyGPSLongitudeRef] as? String { flatExif["GPSLongitudeRef"] = lngRef }
    }

    var exifJson: String? = nil
    if flatExif.isEmpty == false,
       let data = try? JSONSerialization.data(withJSONObject: flatExif),
       let text = String(data: data, encoding: .utf8) {
      exifJson = text
    }
    return (width, height, exifJson)
  }

  private static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let windows = scenes.flatMap(\.windows)
    let window = windows.first(where: \.isKeyWindow) ?? windows.first
    var top = window?.rootViewController
    while let presented = top?.presentedViewController, presented.isBeingDismissed == false {
      top = presented
    }
    return top
  }
}

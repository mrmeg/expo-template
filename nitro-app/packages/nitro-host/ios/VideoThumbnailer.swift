internal import AVFoundation
internal import CoreGraphics
internal import CoreMedia
internal import Foundation
internal import ImageIO
internal import NitroModules
internal import UniformTypeIdentifiers

/// Extracts a frame from a local, bundled, or remote video as a JPEG in the cache directory.
enum VideoThumbnailer {
  static let queue = DispatchQueue(label: "com.mrmeg.host.thumbnailer", qos: .userInitiated)

  static func extract(uri: String, timeSeconds: Double) throws -> ManipulatedImageResult {
    let url = try MediaSourceResolver.resolveURL(uri)
    let asset = AVURLAsset(url: url)
    let generator = AVAssetImageGenerator(asset: asset)
    generator.appliesPreferredTrackTransform = true
    generator.requestedTimeToleranceBefore = .positiveInfinity
    generator.requestedTimeToleranceAfter = .positiveInfinity

    let requested = CMTime(seconds: max(0, timeSeconds), preferredTimescale: 600)
    let cgImage: CGImage
    do {
      cgImage = try generator.copyCGImage(at: requested, actualTime: nil)
    } catch {
      if timeSeconds > 0 {
        cgImage = try generator.copyCGImage(at: .zero, actualTime: nil)
      } else {
        throw RuntimeError("Failed to extract video thumbnail: \(error.localizedDescription)")
      }
    }

    let dir = try FileOps.cacheSubdirectory("host-video-thumbnails")
    let destURL = dir.appendingPathComponent("\(UUID().uuidString).jpg")
    guard let dest = CGImageDestinationCreateWithURL(destURL as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else {
      throw RuntimeError("Could not create JPEG destination for video thumbnail.")
    }
    let options: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: 0.85]
    CGImageDestinationAddImage(dest, cgImage, options as CFDictionary)
    guard CGImageDestinationFinalize(dest) else {
      throw RuntimeError("Failed to write video thumbnail to disk.")
    }

    return ManipulatedImageResult(
      uri: destURL.absoluteString,
      width: Double(cgImage.width),
      height: Double(cgImage.height)
    )
  }
}

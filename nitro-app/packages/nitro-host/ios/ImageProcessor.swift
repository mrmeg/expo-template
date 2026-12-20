internal import CoreGraphics
internal import Foundation
internal import ImageIO
internal import NitroModules
internal import UIKit
internal import UniformTypeIdentifiers

/// Orientation-aware image probing, resizing, HEIC decoding, and re-encoding using ImageIO + UIKit.
enum ImageProcessor {
  static let queue = DispatchQueue(label: "com.mrmeg.host.imageprocessor", qos: .userInitiated)

  static func probeDimensions(uri: String) throws -> ImageDimensions {
    let url = try MediaSourceResolver.resolveLocalFileURL(uri)
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] else {
      throw RuntimeError("Could not decode image dimensions at \(uri).")
    }
    var width = (props[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue ?? 0
    var height = (props[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue ?? 0
    let tiff = props[kCGImagePropertyTIFFDictionary] as? [CFString: Any]
    let orientation = (props[kCGImagePropertyOrientation] as? NSNumber)?.intValue
      ?? (tiff?[kCGImagePropertyTIFFOrientation] as? NSNumber)?.intValue
      ?? 1
    if orientation >= 5 && orientation <= 8 {
      swap(&width, &height)
    }
    guard width > 0 && height > 0 else {
      throw RuntimeError("Image has invalid dimensions at \(uri).")
    }
    return ImageDimensions(width: width, height: height)
  }

  static func manipulate(_ options: ManipulateImageOptions) throws -> ManipulatedImageResult {
    let sourceURL = try MediaSourceResolver.resolveLocalFileURL(options.uri)
    guard let imageSource = CGImageSourceCreateWithURL(sourceURL as CFURL, nil) else {
      throw RuntimeError("Could not open image at \(options.uri).")
    }

    let sourceDims = try probeDimensions(uri: options.uri)
    let srcW = max(1, Int(sourceDims.width.rounded()))
    let srcH = max(1, Int(sourceDims.height.rounded()))

    let targetW: Int
    let targetH: Int
    if let rw = options.resizeWidth, let rh = options.resizeHeight, rw > 0, rh > 0 {
      targetW = max(1, Int(rw.rounded()))
      targetH = max(1, Int(rh.rounded()))
    } else if let rw = options.resizeWidth, rw > 0 {
      targetW = max(1, Int(rw.rounded()))
      targetH = max(1, Int((Double(srcH) * (Double(targetW) / Double(srcW))).rounded()))
    } else if let rh = options.resizeHeight, rh > 0 {
      targetH = max(1, Int(rh.rounded()))
      targetW = max(1, Int((Double(srcW) * (Double(targetH) / Double(srcH))).rounded()))
    } else {
      targetW = srcW
      targetH = srcH
    }

    // Decode with transform applied (bakes EXIF orientation & handles HEIC/HEIF natively).
    let maxPixel = max(targetW, targetH)
    let needsDownscale = targetW < srcW || targetH < srcH
    let decodedCG: CGImage
    if needsDownscale {
      let thumbOpts: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: maxPixel,
        kCGImageSourceShouldCacheImmediately: true,
      ]
      guard let thumb = CGImageSourceCreateThumbnailAtIndex(imageSource, 0, thumbOpts as CFDictionary) else {
        throw RuntimeError("Failed to decode image at \(options.uri).")
      }
      decodedCG = thumb
    } else {
      // Full-resolution decode with orientation baked via UIImage.
      guard let uiImage = UIImage(contentsOfFile: sourceURL.path) else {
        throw RuntimeError("Failed to decode image at \(options.uri).")
      }
      let rendererFormat = UIGraphicsImageRendererFormat()
      rendererFormat.scale = 1.0
      rendererFormat.opaque = options.format.lowercased() == "jpeg"
      let renderer = UIGraphicsImageRenderer(size: CGSize(width: targetW, height: targetH), format: rendererFormat)
      let rendered = renderer.image { _ in
        uiImage.draw(in: CGRect(x: 0, y: 0, width: targetW, height: targetH))
      }
      guard let cg = rendered.cgImage else {
        throw RuntimeError("Failed to render image at \(options.uri).")
      }
      decodedCG = cg
    }

    // Ensure exact requested pixel dimensions if thumbnail aspect rounding differed by 1px.
    let finalCG: CGImage
    if decodedCG.width != targetW || decodedCG.height != targetH {
      let format = UIGraphicsImageRendererFormat()
      format.scale = 1.0
      format.opaque = options.format.lowercased() == "jpeg"
      let renderer = UIGraphicsImageRenderer(size: CGSize(width: targetW, height: targetH), format: format)
      let redrawn = renderer.image { _ in
        UIImage(cgImage: decodedCG).draw(in: CGRect(x: 0, y: 0, width: targetW, height: targetH))
      }
      finalCG = redrawn.cgImage ?? decodedCG
    } else {
      finalCG = decodedCG
    }

    let dir = try FileOps.cacheSubdirectory("host-image-manipulator")
    let lowerFormat = options.format.lowercased()
    let (ext, utType): (String, UTType)
    switch lowerFormat {
    case "png":
      ext = "png"
      utType = .png
    case "webp":
      ext = "webp"
      utType = .webP
    default:
      ext = "jpg"
      utType = .jpeg
    }

    let destURL = dir.appendingPathComponent("\(UUID().uuidString).\(ext)")
    let quality = min(1.0, max(0.0, options.compress))

    guard let dest = CGImageDestinationCreateWithURL(destURL as CFURL, utType.identifier as CFString, 1, nil) else {
      throw RuntimeError("Image encoder does not support format: \(options.format)")
    }
    var destOptions: [CFString: Any] = [:]
    if utType == .jpeg || utType == .webP {
      destOptions[kCGImageDestinationLossyCompressionQuality] = quality
    }
    CGImageDestinationAddImage(dest, finalCG, destOptions as CFDictionary)
    guard CGImageDestinationFinalize(dest) else {
      throw RuntimeError("Failed to write encoded image to \(destURL.path)")
    }

    return ManipulatedImageResult(
      uri: destURL.absoluteString,
      width: Double(finalCG.width),
      height: Double(finalCG.height)
    )
  }
}

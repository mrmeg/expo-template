internal import NitroModules
internal import UIKit

/// Converts NitroUI's 0xRRGGBBAA numbers.
enum HostColor {
  static func uiColor(_ value: Double) throws -> UIColor {
    guard let rgba = UInt32(exactly: value) else {
      throw RuntimeError("Invalid color \(value): expected an integer between 0 and 0xffffffff in 0xRRGGBBAA format.")
    }
    return UIColor(red: CGFloat((rgba >> 24) & 0xff) / 255,
                   green: CGFloat((rgba >> 16) & 0xff) / 255,
                   blue: CGFloat((rgba >> 8) & 0xff) / 255,
                   alpha: CGFloat(rgba & 0xff) / 255)
  }

  /// The color as "#RRGGBBAA", for descriptions.
  static func hex(_ color: UIColor?) -> String? {
    guard let color else { return nil }
    var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
    guard color.getRed(&red, green: &green, blue: &blue, alpha: &alpha) else { return nil }
    func byte(_ component: CGFloat) -> Int { Int((min(max(component, 0), 1) * 255).rounded()) }
    return String(format: "#%02X%02X%02X%02X", byte(red), byte(green), byte(blue), byte(alpha))
  }
}

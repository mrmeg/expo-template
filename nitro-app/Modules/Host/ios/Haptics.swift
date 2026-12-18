internal import UIKit

enum Haptics {
  static func impact(_ style: HapticImpactStyle) {
    let generator: UIImpactFeedbackGenerator
    switch style {
    case .light: generator = UIImpactFeedbackGenerator(style: .light)
    case .medium: generator = UIImpactFeedbackGenerator(style: .medium)
    case .heavy: generator = UIImpactFeedbackGenerator(style: .heavy)
    case .soft: generator = UIImpactFeedbackGenerator(style: .soft)
    case .rigid: generator = UIImpactFeedbackGenerator(style: .rigid)
    }
    generator.impactOccurred()
  }

  static func notification(_ type: HapticNotificationType) {
    let generator = UINotificationFeedbackGenerator()
    switch type {
    case .success: generator.notificationOccurred(.success)
    case .warning: generator.notificationOccurred(.warning)
    case .error: generator.notificationOccurred(.error)
    }
  }

  static func selection() {
    UISelectionFeedbackGenerator().selectionChanged()
  }
}

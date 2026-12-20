internal import CoreFoundation
internal import CoreGraphics
internal import Foundation
internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// Applies rich typography (letterSpacing, italic, underline, strikethrough, lineHeight, alignment,
/// color, fontSize, fontWeight) and styled nested text runs to a NitroUI `Label` (`UILabel`).
enum TextConfigurator {
  final class AppliedState {
    var originalFont: UIFont?
    var originalTextColor: UIColor?
    var lastAppliedFont: UIFont?
    var letterSpacing: Double?
    var italic: Bool = false
    var underline: Bool = false
    var strikethrough: Bool = false
    var runCount: Int = 0
  }

  private static let states = NSMapTable<UILabel, AppliedState>.weakToStrongObjects()

  static func apply(optionsJson: String, to hybridLabel: any HybridLabelSpec) throws {
    guard let label = hybridLabel.view as? UILabel else {
      throw RuntimeError("Expected a NitroUI Label (UILabel), got \(type(of: hybridLabel.view)).")
    }
    guard let data = optionsJson.data(using: .utf8),
          let raw = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
      throw RuntimeError("configureText expects a JSON object.")
    }

    let state = states.object(forKey: label) ?? AppliedState()
    if state.originalFont == nil || label.font != state.lastAppliedFont {
      state.originalFont = label.font
    }
    if state.originalTextColor == nil {
      state.originalTextColor = label.textColor
    }

    let baseFont = state.originalFont ?? label.font ?? UIFont.systemFont(ofSize: 17)
    let baseColor = state.originalTextColor ?? label.textColor ?? .label

    let topLetterSpacing = jsonDouble(raw["letterSpacing"])
    let topItalic = jsonBool(raw["italic"])
    let topUnderline = jsonBool(raw["underline"])
    let topStrikethrough = jsonBool(raw["strikethrough"])
    let topLineHeight = jsonDouble(raw["lineHeight"])
    let topTextAlign = raw["textAlign"] as? String
    let topColorValue = jsonDouble(raw["color"])
    let topColor = try topColorValue.map { try HostColor.uiColor($0) } ?? baseColor
    let topFontSize = jsonDouble(raw["fontSize"])
    let topFontWeight = raw["fontWeight"] as? String

    let paragraph = buildParagraphStyle(for: label, lineHeight: topLineHeight, textAlign: topTextAlign)

    let built = NSMutableAttributedString()
    var anyItalic = topItalic ?? false
    var anyUnderline = topUnderline ?? false
    var anyStrikethrough = topStrikethrough ?? false
    var effectiveLetterSpacing = topLetterSpacing
    let runCount: Int

    if let rawRuns = raw["runs"] as? [[String: Any]] {
      runCount = rawRuns.count
      for run in rawRuns {
        let runText = (run["text"] as? String) ?? ""
        let runColorValue = jsonDouble(run["color"])
        let runColor = try runColorValue.map { try HostColor.uiColor($0) } ?? topColor
        let runFontSize = jsonDouble(run["fontSize"]) ?? topFontSize
        let runFontWeight = (run["fontWeight"] as? String) ?? topFontWeight
        let runItalic = jsonBool(run["italic"]) ?? topItalic
        let runUnderline = jsonBool(run["underline"]) ?? topUnderline ?? false
        let runStrikethrough = jsonBool(run["strikethrough"]) ?? topStrikethrough ?? false
        let runLetterSpacing = jsonDouble(run["letterSpacing"]) ?? topLetterSpacing

        if runItalic == true { anyItalic = true }
        if runUnderline { anyUnderline = true }
        if runStrikethrough { anyStrikethrough = true }
        if effectiveLetterSpacing == nil, let runLetterSpacing {
          effectiveLetterSpacing = runLetterSpacing
        }

        let attrs = makeAttributes(
          baseFont: baseFont,
          fontSize: runFontSize,
          fontWeight: runFontWeight,
          italic: runItalic,
          color: runColor,
          underline: runUnderline,
          strikethrough: runStrikethrough,
          letterSpacing: runLetterSpacing,
          paragraphStyle: paragraph
        )
        built.append(NSAttributedString(string: runText, attributes: attrs))
      }
    } else {
      runCount = 0
      let text = label.attributedText?.string ?? label.text ?? ""
      let attrs = makeAttributes(
        baseFont: baseFont,
        fontSize: topFontSize,
        fontWeight: topFontWeight,
        italic: topItalic,
        color: topColor,
        underline: topUnderline ?? false,
        strikethrough: topStrikethrough ?? false,
        letterSpacing: topLetterSpacing,
        paragraphStyle: paragraph
      )
      built.append(NSAttributedString(string: text, attributes: attrs))
    }

    if topTextAlign != nil {
      label.textAlignment = paragraph.alignment
    }
    label.attributedText = built

    state.lastAppliedFont = label.font
    state.letterSpacing = effectiveLetterSpacing
    state.italic = anyItalic
    state.underline = anyUnderline
    state.strikethrough = anyStrikethrough
    state.runCount = runCount
    states.setObject(state, forKey: label)

    label.invalidateIntrinsicContentSize()
    label.setNeedsLayout()
    // `HybridLabelSpec` inherits NitroUIRenderer's public `View` protocol, which exposes
    // `layoutNode` and `invalidateLayout()` (`layoutNode.markDirty()` + `LayoutRequests.shared.add(self)`).
    hybridLabel.invalidateLayout()
  }

  static func clear(on hybridLabel: any HybridLabelSpec) throws {
    guard let label = hybridLabel.view as? UILabel else {
      throw RuntimeError("Expected a NitroUI Label (UILabel), got \(type(of: hybridLabel.view)).")
    }
    let state = states.object(forKey: label)
    states.removeObject(forKey: label)

    let text = label.attributedText?.string ?? label.text ?? ""
    let font = state?.originalFont ?? label.font ?? UIFont.systemFont(ofSize: 17)
    let color = state?.originalTextColor ?? label.textColor ?? .label
    let paragraph = buildParagraphStyle(for: label, lineHeight: nil, textAlign: nil)
    let clean = NSAttributedString(
      string: text,
      attributes: [
        .font: font,
        .foregroundColor: color,
        .paragraphStyle: paragraph,
      ]
    )
    label.font = font
    label.textColor = color
    label.attributedText = clean

    label.invalidateIntrinsicContentSize()
    label.setNeedsLayout()
    hybridLabel.invalidateLayout()
  }

  static func describe(_ label: UILabel) -> [String: Any] {
    if let state = states.object(forKey: label) {
      var info: [String: Any] = [
        "italic": state.italic,
        "underline": state.underline,
        "strikethrough": state.strikethrough,
        "runCount": state.runCount,
      ]
      if let spacing = state.letterSpacing {
        info["letterSpacing"] = spacing
      }
      if let text = label.attributedText?.string ?? label.text {
        info["text"] = text
      }
      return info
    }

    var info: [String: Any] = [
      "italic": false,
      "underline": false,
      "strikethrough": false,
      "runCount": 0,
    ]
    if let attributed = label.attributedText, attributed.length > 0 {
      let attrs = attributed.attributes(at: 0, effectiveRange: nil)
      if let kern = attrs[.kern] as? NSNumber {
        info["letterSpacing"] = kern.doubleValue
      }
      if let font = attrs[.font] as? UIFont {
        let hasItalicTrait = font.fontDescriptor.symbolicTraits.contains(.traitItalic)
        let hasOblique = (attrs[.obliqueness] as? NSNumber)?.doubleValue ?? 0 != 0
        info["italic"] = hasItalicTrait || hasOblique
      }
      if let underline = attrs[.underlineStyle] as? NSNumber, underline.intValue != 0 {
        info["underline"] = true
      }
      if let strike = attrs[.strikethroughStyle] as? NSNumber, strike.intValue != 0 {
        info["strikethrough"] = true
      }
      info["text"] = attributed.string
    } else if let text = label.text {
      info["text"] = text
    }
    return info
  }

  private static func buildParagraphStyle(
    for label: UILabel,
    lineHeight: Double?,
    textAlign: String?
  ) -> NSMutableParagraphStyle {
    let paragraph: NSMutableParagraphStyle
    if let existing = label.attributedText,
       existing.length > 0,
       let current = existing.attribute(.paragraphStyle, at: 0, effectiveRange: nil) as? NSParagraphStyle,
       let copy = current.mutableCopy() as? NSMutableParagraphStyle {
      paragraph = copy
    } else {
      paragraph = NSMutableParagraphStyle()
      paragraph.alignment = label.textAlignment
      paragraph.lineBreakMode = label.lineBreakMode
    }
    if let lineHeight, lineHeight > 0 {
      paragraph.minimumLineHeight = CGFloat(lineHeight)
      paragraph.maximumLineHeight = CGFloat(lineHeight)
    }
    if let textAlign {
      let isRTL = label.effectiveUserInterfaceLayoutDirection == .rightToLeft
      switch textAlign {
      case "start": paragraph.alignment = isRTL ? .right : .left
      case "center": paragraph.alignment = .center
      case "end": paragraph.alignment = isRTL ? .left : .right
      case "justify": paragraph.alignment = .justified
      default: break
      }
    }
    return paragraph
  }

  private static func makeAttributes(
    baseFont: UIFont,
    fontSize: Double?,
    fontWeight: String?,
    italic: Bool?,
    color: UIColor,
    underline: Bool,
    strikethrough: Bool,
    letterSpacing: Double?,
    paragraphStyle: NSParagraphStyle
  ) -> [NSAttributedString.Key: Any] {
    let (resolvedFont, syntheticOblique) = resolveFont(
      base: baseFont,
      fontSize: fontSize,
      fontWeight: fontWeight,
      italic: italic
    )
    var attrs: [NSAttributedString.Key: Any] = [
      .font: resolvedFont,
      .foregroundColor: color,
      .paragraphStyle: paragraphStyle,
    ]
    if let letterSpacing {
      attrs[.kern] = NSNumber(value: letterSpacing)
    }
    if underline {
      attrs[.underlineStyle] = NSUnderlineStyle.single.rawValue
    }
    if strikethrough {
      attrs[.strikethroughStyle] = NSUnderlineStyle.single.rawValue
    }
    if syntheticOblique {
      attrs[.obliqueness] = NSNumber(value: 0.2)
    }
    return attrs
  }

  private static func resolveFont(
    base: UIFont,
    fontSize: Double?,
    fontWeight: String?,
    italic: Bool?
  ) -> (UIFont, Bool) {
    let targetSize = fontSize.map { CGFloat($0) } ?? base.pointSize
    let isSystem = base.familyName.hasPrefix(".") || base.fontName.hasPrefix(".SF")

    var font: UIFont
    if isSystem, let fontWeight, let uiWeight = parseUIFontWeight(fontWeight) {
      font = UIFont.systemFont(ofSize: targetSize, weight: uiWeight)
    } else if targetSize != base.pointSize {
      font = base.withSize(targetSize)
    } else {
      font = base
    }

    var traits = font.fontDescriptor.symbolicTraits
    var traitsChanged = false
    if !isSystem, let fontWeight {
      let isBold = isBoldWeight(fontWeight)
      if isBold && !traits.contains(.traitBold) {
        traits.insert(.traitBold)
        traitsChanged = true
      } else if !isBold && traits.contains(.traitBold) {
        traits.remove(.traitBold)
        traitsChanged = true
      }
    }
    if let italic {
      if italic && !traits.contains(.traitItalic) {
        traits.insert(.traitItalic)
        traitsChanged = true
      } else if !italic && traits.contains(.traitItalic) {
        traits.remove(.traitItalic)
        traitsChanged = true
      }
    }

    var syntheticOblique = false
    if traitsChanged {
      if let descriptor = font.fontDescriptor.withSymbolicTraits(traits) {
        font = UIFont(descriptor: descriptor, size: targetSize)
      } else if italic == true {
        syntheticOblique = true
      }
    }
    if italic == true && !font.fontDescriptor.symbolicTraits.contains(.traitItalic) {
      syntheticOblique = true
    }
    return (font, syntheticOblique)
  }

  private static func parseUIFontWeight(_ value: String) -> UIFont.Weight? {
    switch value.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
    case "100", "thin": return .thin
    case "200", "ultralight", "extra-light": return .ultraLight
    case "300", "light": return .light
    case "400", "normal", "regular": return .regular
    case "500", "medium": return .medium
    case "600", "semibold", "semi-bold": return .semibold
    case "700", "bold": return .bold
    case "800", "heavy", "extrabold", "extra-bold": return .heavy
    case "900", "black": return .black
    default: return nil
    }
  }

  private static func isBoldWeight(_ value: String) -> Bool {
    switch value.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
    case "600", "semibold", "semi-bold", "700", "bold", "800", "heavy", "extrabold", "extra-bold", "900", "black":
      return true
    default:
      return false
    }
  }

  private static func jsonBool(_ value: Any?) -> Bool? {
    guard let number = value as? NSNumber, CFGetTypeID(number) == CFBooleanGetTypeID() else { return nil }
    return number.boolValue
  }

  private static func jsonDouble(_ value: Any?) -> Double? {
    guard let number = value as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID() else { return nil }
    let d = number.doubleValue
    return d.isFinite ? d : nil
  }
}

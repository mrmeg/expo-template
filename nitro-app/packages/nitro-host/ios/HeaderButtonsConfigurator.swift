internal import CoreFoundation
internal import Foundation
internal import NitroModules
internal import UIKit

/// Configures native `UINavigationItem` left/right `UIBarButtonItem`s for the enclosing `UIViewController`
/// of a NitroUI anchor view.
enum HeaderButtonsConfigurator {
  private struct ParsedButton {
    let id: String
    let title: String?
    let systemIcon: String?
    let tintColor: UIColor?
    let disabled: Bool
    let accessibilityLabel: String?
  }

  private final class AnchorState {
    weak var controller: UIViewController?
    var leftGeneration: Int = 0
    var rightGeneration: Int = 0
    var leftButtons: [[String: Any]] = []
    var rightButtons: [[String: Any]] = []
  }

  private static let states = NSMapTable<UIView, AnchorState>.weakToStrongObjects()
  private static let maxAttachRetries = 5

  static func set(
    anchorView: UIView,
    side: HeaderButtonSide,
    buttonsJson: String,
    onPress: any Callback<String, Void>
  ) throws {
    let buttons = try parseButtons(buttonsJson)
    let state = states.object(forKey: anchorView) ?? {
      let created = AnchorState()
      states.setObject(created, forKey: anchorView)
      return created
    }()

    let generation = bumpGeneration(state, side: side)
    let descriptions = buttons.map { button -> [String: Any] in
      var entry: [String: Any] = [
        "id": button.id,
        "enabled": !button.disabled,
      ]
      if let title = button.title { entry["title"] = title }
      if let icon = button.systemIcon { entry["systemIcon"] = icon }
      if let tint = HostColor.hex(button.tintColor) { entry["tintColor"] = tint }
      if let label = button.accessibilityLabel { entry["accessibilityLabel"] = label }
      return entry
    }
    storeDescriptions(descriptions, in: state, side: side)

    applyWithRetry(
      anchorView: anchorView,
      state: state,
      side: side,
      generation: generation,
      buttons: buttons,
      onPress: onPress,
      remainingRetries: maxAttachRetries
    )
  }

  static func clear(anchorView: UIView, side: HeaderButtonSide) {
    let state = states.object(forKey: anchorView)
    if let state {
      _ = bumpGeneration(state, side: side)
      storeDescriptions([], in: state, side: side)
    }
    let controller = findViewController(from: anchorView) ?? state?.controller
    guard let controller else { return }
    switch side {
    case .left:
      controller.navigationItem.leftBarButtonItems = nil
    case .right:
      controller.navigationItem.rightBarButtonItems = nil
    }
  }

  static func describe(for view: UIView) -> [String: Any]? {
    let state = states.object(forKey: view)
    let controller = findViewController(from: view) ?? state?.controller
    let hasLeft = state?.leftButtons.isEmpty == false || (controller?.navigationItem.leftBarButtonItems?.isEmpty == false)
    let hasRight = state?.rightButtons.isEmpty == false || (controller?.navigationItem.rightBarButtonItems?.isEmpty == false)
    guard state != nil || hasLeft || hasRight else { return nil }

    var info: [String: Any] = [:]
    if let state {
      info["headerLeftButtons"] = state.leftButtons
      info["headerRightButtons"] = state.rightButtons
    } else if let controller {
      info["headerLeftButtons"] = describeBarItems(controller.navigationItem.leftBarButtonItems)
      info["headerRightButtons"] = describeBarItems(controller.navigationItem.rightBarButtonItems)
    }
    if let controller {
      info["headerLeftBarButtonCount"] = controller.navigationItem.leftBarButtonItems?.count ?? 0
      info["headerRightBarButtonCount"] = controller.navigationItem.rightBarButtonItems?.count ?? 0
    }
    return info
  }

  private static func applyWithRetry(
    anchorView: UIView,
    state: AnchorState,
    side: HeaderButtonSide,
    generation: Int,
    buttons: [ParsedButton],
    onPress: any Callback<String, Void>,
    remainingRetries: Int
  ) {
    guard currentGeneration(state, side: side) == generation else { return }
    if let controller = findViewController(from: anchorView) {
      state.controller = controller
      let items = buttons.map { makeBarButtonItem($0, onPress: onPress) }
      switch side {
      case .left:
        controller.navigationItem.leftBarButtonItems = items.isEmpty ? nil : items
      case .right:
        controller.navigationItem.rightBarButtonItems = items.isEmpty ? nil : items
      }
      return
    }
    guard remainingRetries > 0 else { return }
    DispatchQueue.main.async { [weak anchorView, weak state] in
      guard let anchorView, let state else { return }
      applyWithRetry(
        anchorView: anchorView,
        state: state,
        side: side,
        generation: generation,
        buttons: buttons,
        onPress: onPress,
        remainingRetries: remainingRetries - 1
      )
    }
  }

  private static func makeBarButtonItem(
    _ button: ParsedButton,
    onPress: any Callback<String, Void>
  ) -> UIBarButtonItem {
    let icon = button.systemIcon.flatMap { name in name.isEmpty ? nil : UIImage(systemName: name) }
    let title = button.title ?? ""
    let buttonId = button.id
    let action = UIAction(title: title, image: icon) { _ in
      onPress.callAndForget(buttonId)
    }
    let item = UIBarButtonItem(primaryAction: action)
    if let tintColor = button.tintColor {
      item.tintColor = tintColor
    }
    item.isEnabled = !button.disabled
    if let label = button.accessibilityLabel, !label.isEmpty {
      item.accessibilityLabel = label
    } else if !title.isEmpty {
      item.accessibilityLabel = title
    }
    return item
  }

  private static func findViewController(from view: UIView) -> UIViewController? {
    var responder: UIResponder? = view.next
    while let current = responder {
      if let vc = current as? UIViewController { return vc }
      responder = current.next
    }
    return nil
  }

  private static func parseButtons(_ json: String) throws -> [ParsedButton] {
    guard let data = json.data(using: .utf8),
          let array = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
      throw RuntimeError("setHeaderButtons expects a JSON array of button objects.")
    }
    return try array.enumerated().map { index, raw in
      let id = (raw["id"] as? String) ?? "button-\(index)"
      let title = raw["title"] as? String
      let systemIcon = raw["systemIcon"] as? String
      let tintValue = jsonDouble(raw["tintColor"])
      let tintColor = try tintValue.map { try HostColor.uiColor($0) }
      let disabled = jsonBool(raw["disabled"]) ?? false
      let accessibilityLabel = raw["accessibilityLabel"] as? String
      return ParsedButton(
        id: id,
        title: title,
        systemIcon: systemIcon,
        tintColor: tintColor,
        disabled: disabled,
        accessibilityLabel: accessibilityLabel
      )
    }
  }

  private static func describeBarItems(_ items: [UIBarButtonItem]?) -> [[String: Any]] {
    guard let items else { return [] }
    return items.map { item in
      var entry: [String: Any] = ["enabled": item.isEnabled]
      if let title = item.title { entry["title"] = title }
      if let label = item.accessibilityLabel { entry["accessibilityLabel"] = label }
      if let tint = HostColor.hex(item.tintColor) { entry["tintColor"] = tint }
      return entry
    }
  }

  private static func bumpGeneration(_ state: AnchorState, side: HeaderButtonSide) -> Int {
    switch side {
    case .left:
      state.leftGeneration += 1
      return state.leftGeneration
    case .right:
      state.rightGeneration += 1
      return state.rightGeneration
    }
  }

  private static func currentGeneration(_ state: AnchorState, side: HeaderButtonSide) -> Int {
    switch side {
    case .left: return state.leftGeneration
    case .right: return state.rightGeneration
    }
  }

  private static func storeDescriptions(_ descriptions: [[String: Any]], in state: AnchorState, side: HeaderButtonSide) {
    switch side {
    case .left: state.leftButtons = descriptions
    case .right: state.rightButtons = descriptions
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

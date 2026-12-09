import ExpoModulesCore

/// Moduł „NexoGlass”: natywne pływające przyciski w Liquid Glass (SwiftUI).
public final class NexoGlassModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NexoGlass")

    /// Czy system ma Liquid Glass (iOS 26+). JS używa natywnego widoku tylko wtedy – starsze iOS zostają przy wersji z JS.
    Constant("isLiquidGlassAvailable") { () -> Bool in
      if #available(iOS 26, macOS 26, *) {
        return true
      }
      return false
    }

    View(NexoGlassControls.self)
  }
}

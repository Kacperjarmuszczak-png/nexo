import ExpoModulesCore
import SwiftUI

/// Jeden okrągły przycisk w rzędzie (dane z JS; etykieta już przetłumaczona).
struct GlassControlItem: Record {
  @Field var id: String = ""
  /// Nazwa SF Symbol, np. "xmark", "heart.fill".
  @Field var systemImage: String = ""
  /// Etykieta dostępności (VoiceOver) – przycisk nie ma podpisu.
  @Field var label: String = ""
  /// Średnica obszaru ikony w punktach.
  @Field var size: Double = 66
  @Field var iconSize: Double = 28
  @Field var iconColor: Color? = nil
  /// Wyróżniony przycisk (.glassProminent, kolor `tint`). W rzędzie decyzji nie używany – projekt właściciela to neutralne szkło.
  @Field var prominent: Bool = false
  @Field var enabled: Bool = true
}

final class NexoGlassControlsProps: ExpoSwiftUI.ViewProps {
  @Field var items: [GlassControlItem] = []
  /// Odległość, poniżej której kształty szkła w GlassEffectContainer zlewają się w jeden.
  @Field var spacing: Double = 26
  @Field var tint: Color? = nil
  var onItemPress = EventDispatcher()
}

/**
 Pływający rząd przycisków w Liquid Glass – tylko nawigacja i pływające kontrolki, nie tło list ani kart z danymi.

 - iOS 26+: `GlassEffectContainer` + `.buttonStyle(.glass)` / `.glassProminent` (szkło interaktywne, zlewa się przy zbliżeniu).
   Bez dodatkowego `.glassEffect` na całym rzędzie – szkło na szkle Apple odradza (przyciski już są szklane).
 - „Ogranicz przezroczystość”: na każdym iOS kryjące, ciemne koła z obrysem – czytelne na dowolnym zdjęciu.
 - iOS < 26: `.ultraThinMaterial` jako zapas (aplikacja ma deployment target 16.4).
 */
struct NexoGlassControls: ExpoSwiftUI.View {
  @ObservedObject var props: NexoGlassControlsProps
  @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

  init(props: NexoGlassControlsProps) {
    self.props = props
  }

  var body: some View {
    Group {
      if reduceTransparency {
        row { item in
          plainButton(item).background(Self.opaqueFill, in: Circle()).overlay(Circle().strokeBorder(Self.opaqueRim, lineWidth: 1))
        }
      } else {
        if #available(iOS 26, macOS 26, *) {
          GlassEffectContainer(spacing: props.spacing) {
            row { item in glassButton(item) }
          }
        } else {
          row { item in
            plainButton(item).background(.ultraThinMaterial, in: Circle()).overlay(Circle().strokeBorder(Color.white.opacity(0.30), lineWidth: 0.5))
          }
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }

  /// Kryjące tło przy „Ogranicz przezroczystość” – grafit z palety aplikacji (`glassSolid` #1F1F21).
  private static let opaqueFill = Color(red: 31.0 / 255, green: 31.0 / 255, blue: 33.0 / 255)
  private static let opaqueRim = Color.white.opacity(0.35)

  private func row<Content: View>(@ViewBuilder _ content: @escaping (GlassControlItem) -> Content) -> some View {
    HStack(spacing: props.spacing) {
      ForEach(props.items.indices, id: \.self) { index in
        content(props.items[index])
      }
    }
  }

  private func icon(_ item: GlassControlItem) -> some View {
    Image(systemName: item.systemImage)
      .font(.system(size: item.iconSize, weight: .bold))
      .foregroundStyle(item.iconColor ?? .white)
      .opacity(item.enabled ? 1 : 0.35)
      .frame(width: item.size, height: item.size)
      .contentShape(Circle())
  }

  private func press(_ item: GlassControlItem) {
    props.onItemPress(["id": item.id])
  }

  @available(iOS 26, macOS 26, *)
  @ViewBuilder
  private func glassButton(_ item: GlassControlItem) -> some View {
    if item.prominent {
      Button { press(item) } label: { icon(item) }
        .buttonStyle(.glassProminent)
        .buttonBorderShape(.circle)
        .tint(props.tint)
        .disabled(!item.enabled)
        .accessibilityLabel(item.label)
    } else {
      Button { press(item) } label: { icon(item) }
        .buttonStyle(.glass)
        .buttonBorderShape(.circle)
        .disabled(!item.enabled)
        .accessibilityLabel(item.label)
    }
  }

  private func plainButton(_ item: GlassControlItem) -> some View {
    Button { press(item) } label: { icon(item) }
      .buttonStyle(.plain)
      .disabled(!item.enabled)
      .accessibilityLabel(item.label)
  }
}

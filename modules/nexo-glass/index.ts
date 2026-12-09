import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

/** Przycisk w natywnym rzędzie Liquid Glass (`modules/nexo-glass/ios/NexoGlassControls.swift`). */
export type GlassControlItem = {
  id: string;
  /** Nazwa SF Symbol, np. "xmark", "heart.fill". */
  systemImage: string;
  /** Etykieta dostępności (już przetłumaczona). */
  label: string;
  size?: number;
  iconSize?: number;
  iconColor?: string;
  prominent?: boolean;
  enabled?: boolean;
};

export type NexoGlassControlsProps = ViewProps & {
  items: GlassControlItem[];
  spacing?: number;
  tint?: string;
  onItemPress?: (e: { nativeEvent: { id: string } }) => void;
};

/**
 * Natywny rząd przycisków Liquid Glass – tylko iOS 26+ ze zbudowanym modułem (`index.ios.ts`).
 * Na webie, Androidzie, starszym iOS i w Expo Go: null – zostaje wersja z JS.
 */
export const NexoGlassControls: ComponentType<NexoGlassControlsProps> | null = null;

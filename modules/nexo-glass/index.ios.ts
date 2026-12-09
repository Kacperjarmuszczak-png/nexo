import type { ComponentType } from 'react';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { NexoGlassControlsProps } from './index';

export type { GlassControlItem, NexoGlassControlsProps } from './index';

// Bez modułu w buildzie (Expo Go, stary build) – null, bez ostrzeżeń o brakującym widoku.
const mod = requireOptionalNativeModule<{ isLiquidGlassAvailable?: boolean }>('NexoGlass');

/** Tylko iOS 26+ – na starszym iOS zostaje dopracowana wersja z JS (moduł i tak ma zapas `.ultraThinMaterial`). */
export const NexoGlassControls: ComponentType<NexoGlassControlsProps> | null = mod?.isLiquidGlassAvailable
  ? requireNativeView<NexoGlassControlsProps>('NexoGlass', 'NexoGlassControls')
  : null;

/**
 * Glass layer indirection for NitroUI. See the plain `glassLayer.tsx` for the
 * names every variant exports.
 *
 * NitroUI's glass package draws one material: Liquid Glass, on iOS 26 and
 * later. It has no plain blur view, so both of the kit's layers use it where
 * it exists, and elsewhere (older iOS, Android) `Glass` draws its solid fill.
 */
import { Platform, View } from 'react-native'
import { isLiquidGlassSupported as liquidGlassSupported, LiquidGlassView } from 'nitro-ui-glass'
import type { GlassBackdropViewProps, GlassBlurLayerProps, LiquidGlassLayerProps } from 'original:packages/ui/src/components/glassLayer.tsx'

export type { GlassBackdropViewProps, GlassBlurLayerProps, GlassViewRef, LiquidGlassLayerProps } from 'original:packages/ui/src/components/glassLayer.tsx'

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const

export function GlassBlurLayer({ scheme }: GlassBlurLayerProps) {
  if (!liquidGlassSupported) return null
  return <LiquidGlassView layout={FILL} effect="regular" colorScheme={scheme} isUserInteractionEnabled={false} />
}

export function GlassBackdropView(props: GlassBackdropViewProps) {
  return <View {...props} />
}

export function LiquidGlassLayer({ scheme, radius, interactive, tintColor }: LiquidGlassLayerProps) {
  if (!liquidGlassSupported) return null
  return (
    <LiquidGlassView
      layout={FILL}
      style={{ cornerRadius: radius }}
      effect="regular"
      colorScheme={scheme}
      interactive={interactive}
      tintColor={tintColor}
      isUserInteractionEnabled={interactive === true}
    />
  )
}

export function isLiquidGlassSupported(): boolean {
  return liquidGlassSupported
}

export function isBlurAvailable(): boolean {
  return liquidGlassSupported
}

/** NitroUI does not report the Reduce Transparency setting. */
export function useReduceTransparency(): boolean {
  return false
}

export const glassPlatform = { os: Platform.OS as 'ios' | 'android', apiLevel: 0 }

import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { PassthroughView as PassthroughViewHybrid } from './PassthroughView.nitro'

/** Props for a {@link PassthroughView}: the shared NitroUI view props. */
export type PassthroughViewProps = SharedViewProps

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    HostPassthroughView: { view: PassthroughViewHybrid; props: PassthroughViewProps }
  }
}

/**
 * Lays out its children like a NitroUI `View`, but never takes a touch itself: a touch that misses every
 * child reaches the view below (React Native's `pointerEvents="box-none"`).
 */
export const PassthroughView = registerView('HostPassthroughView', () => new PassthroughViewHybrid(), viewPropsSetters)

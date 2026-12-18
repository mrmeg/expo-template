import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/PassthroughView'

/** A plain view that never takes a touch itself, while its children take theirs (`pointerEvents="box-none"`). */
@iOS({ language: 'swift', implementation: { className: 'HybridPassthroughView' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridPassthroughView' } })
export declare class PassthroughView extends View {
  public constructor()
}

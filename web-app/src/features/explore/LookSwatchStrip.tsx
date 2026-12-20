/**
 * A look's light or dark palette strip (`client/showcase/LookSwatches.tsx`).
 */
import { lookStrip } from '@/client/showcase/lookReference'
import type { DemoLook, Scheme } from '@/client/showcase/looks'
import { cx } from '@mrmeg/web-ui'

import styles from './LookSwatchStrip.module.css'

export function LookSwatchStrip({
  look,
  scheme,
  height = 22,
}: {
  look: DemoLook['look']
  scheme: Scheme
  height?: number
}) {
  const colors = lookStrip(look, scheme)
  return (
    <div className={styles.strip} style={{ height }} aria-hidden="true">
      {colors.map((color, index) => (
        <div
          key={index}
          className={cx(styles.swatch, index === 0 && styles.swatchLead)}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  )
}

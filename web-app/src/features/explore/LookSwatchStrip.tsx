/**
 * A look's light or dark palette strip (`client/showcase/LookSwatches.tsx`).
 */
import { cx } from '~/kit'

import { lookStrip, type LookScheme, type LookSummary } from './looksData'
import styles from './LookSwatchStrip.module.css'

export function LookSwatchStrip({
  look,
  scheme,
  height = 22,
}: {
  look: LookSummary
  scheme: LookScheme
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

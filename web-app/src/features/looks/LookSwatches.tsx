/**
 * A look's palette as a strip of plain swatches: background, card, text,
 * accent, primary. Drawn from the resolved reference colors (`lookReference.ts`)
 * with no look applied, so a tile always shows the look it stands for.
 */
import { lookStrip } from '@/client/showcase/lookReference'
import type { Scheme } from '@/client/showcase/looks'
import type { Look } from '@mrmeg/expo-ui/state'

import styles from './LookSwatches.module.css'

export function LookSwatchStrip({
  look,
  scheme,
  height = 28,
  testId,
}: {
  look: Look
  scheme: Scheme
  height?: number
  testId?: string
}) {
  const colors = lookStrip(look, scheme)

  return (
    <div
      data-testid={testId}
      className={styles.strip}
      style={{ height }}
      aria-hidden="true"
    >
      {colors.map((color, index) => (
        <span
          key={index}
          className={index === 0 ? styles.lead : styles.cell}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  )
}

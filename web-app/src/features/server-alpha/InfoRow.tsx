/** A label and its value, as the Expo screens' `InfoRow`: the value under the label, wrapping rather than cut. */
import { cx, Item, ItemContent, ItemDescription, ItemTitle } from '~/kit'

import styles from './ServerAlpha.module.css'

export function InfoRow({ label, value, code = false }: { label: string; value: string; code?: boolean }) {
  return (
    <Item>
      <ItemContent>
        <ItemTitle>{label}</ItemTitle>
        <ItemDescription className={cx(code && styles.code)}>{value}</ItemDescription>
      </ItemContent>
    </Item>
  )
}

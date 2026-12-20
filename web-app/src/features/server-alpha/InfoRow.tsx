/** A label and its value, as the Expo screens' `InfoRow`: the value under the label, wrapping rather than cut. */
import { Item, ItemContent, ItemDescription, ItemTitle } from '@mrmeg/web-ui'

export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Item>
      <ItemContent>
        <ItemTitle>{label}</ItemTitle>
        <ItemDescription>{value}</ItemDescription>
      </ItemContent>
    </Item>
  )
}

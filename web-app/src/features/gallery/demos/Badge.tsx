import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle, Text } from '@mrmeg/web-ui'
import { Badge } from '@mrmeg/web-ui/kit/Badge'

import { Example } from '../Example'

const SAMPLE_ORDERS = [
  { id: '1001', placed: 'Placed today', status: 'Paid', tone: 'success' },
  { id: '1002', placed: 'Placed yesterday', status: 'Due soon', tone: 'warning' },
  { id: '1003', placed: 'Placed on Monday', status: 'In transit', tone: 'info' },
  { id: '1004', placed: 'Placed last week', status: 'Overdue', tone: 'destructive' },
] as const

export default function BadgeDemo() {
  return (
    <>
      <Example title="Variants" description="The solid variants are for the loud cases.">
        <Badge>Active</Badge>
        <Badge variant="secondary">Draft</Badge>
        <Badge variant="outline">Beta</Badge>
        <Badge variant="destructive">Failed</Badge>
      </Example>

      <Example title="Tinted" description="For status that sits in content: a soft fill of the tone's color, with ink of the same hue that reads at 4.5:1.">
        <Badge variant="tinted" tone="success">Paid</Badge>
        <Badge variant="tinted" tone="warning">Due soon</Badge>
        <Badge variant="tinted" tone="info">In transit</Badge>
        <Badge variant="tinted" tone="destructive">Overdue</Badge>
        <Badge variant="tinted" tone="neutral">Archived</Badge>
      </Example>

      <Example title="In a line of text" layout="column">
        <Text>
          The export runs nightly <Badge variant="tinted" tone="info" text="Beta" /> and keeps the last seven files.
        </Text>
      </Example>

      <Example title="In rows" description="Sample orders." layout="column">
        <ItemGroup>
          {SAMPLE_ORDERS.map(order => (
            <Item key={order.id}>
              <ItemContent>
                <ItemTitle>{`Order ${order.id}`}</ItemTitle>
                <ItemDescription>{order.placed}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge variant="tinted" tone={order.tone}>{order.status}</Badge>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      </Example>
    </>
  )
}

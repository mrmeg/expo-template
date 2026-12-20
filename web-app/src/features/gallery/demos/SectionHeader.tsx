import { Button, EmptyState, Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@mrmeg/web-ui'
import { Badge } from '@mrmeg/web-ui/kit/Badge'
import { SectionHeader } from '@mrmeg/web-ui/kit/SectionHeader'

import { Example } from '../Example'

export default function SectionHeaderDemo() {
  return (
    <>
      <Example title="Title and description" description="Leading by default. The page's own title is the h1, so this one is an h2 unless as says otherwise." layout="column">
        <SectionHeader as="h3" title="Recent orders" description="Orders from the last 30 days." />
      </Example>

      <Example title="Title only" layout="column">
        <SectionHeader as="h3" title="Payment methods" />
      </Example>

      <Example title="Centered" description="For a single-message page, not for every section. The description is held narrow." layout="column">
        <SectionHeader
          as="h3"
          align="center"
          title="You're all set"
          description="Your workspace is ready. Invite your team or start with a sample project, and change either later in settings."
        />
      </Example>

      <Example title="Introducing a section" description="Sample orders. There is no label slot above the title: a small label goes on the data it names, such as a group's title." layout="column">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <SectionHeader as="h3" title="Recent orders" description="Sample orders from the last 30 days." />
          <ItemGroup>
            <Item>
              <ItemContent>
                <ItemTitle>Order 1001</ItemTitle>
                <ItemDescription>Placed today</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge variant="tinted" tone="success">Paid</Badge>
              </ItemActions>
            </Item>
            <Item>
              <ItemContent>
                <ItemTitle>Order 1002</ItemTitle>
                <ItemDescription>Placed yesterday</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge variant="tinted" tone="warning">Due soon</Badge>
              </ItemActions>
            </Item>
          </ItemGroup>
        </div>
      </Example>

      <Example title="Above an empty section" layout="column">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <SectionHeader as="h3" title="Saved searches" />
          <EmptyState title="No saved searches" description="Save a search to find it here." action={<Button preset="outline" size="sm">New search</Button>} />
        </div>
      </Example>
    </>
  )
}

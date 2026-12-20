import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { Checkbox, Icon, Item, ItemActions, ItemChevron, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@mrmeg/web-ui'
import { Badge } from '@mrmeg/web-ui/kit/Badge'

import { Example } from '../Example'

export default function ItemDemo() {
  const [pressed, setPressed] = useState(0)
  const [backup, setBackup] = useState(true)
  return (
    <>
      <Example
        title="A group of rows"
        description="Full-width rows under a title, hairlines inset under the text, no box around the group. A row that navigates is a link; one that acts is a button."
        layout="column"
      >
        <ItemGroup title="Account" footer="Signed in as sample@example.com">
          <Item asChild>
            <Link to="/components/$id" params={{ id: 'Avatar' }}>
              <ItemContent>
                <ItemTitle>Edit profile</ItemTitle>
              </ItemContent>
              <ItemChevron />
            </Link>
          </Item>
          <Item onClick={() => setPressed(count => count + 1)}>
            <ItemContent>
              <ItemTitle>Send a test email</ItemTitle>
              <ItemDescription>{pressed === 0 ? 'A button row' : `Pressed ${pressed} ${pressed === 1 ? 'time' : 'times'}`}</ItemDescription>
            </ItemContent>
          </Item>
          <Item>
            <ItemContent>
              <ItemTitle>Back up nightly</ItemTitle>
              <ItemDescription>A static row with a control</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Checkbox aria-label="Back up nightly" checked={backup} onCheckedChange={setBackup} />
            </ItemActions>
          </Item>
        </ItemGroup>
      </Example>

      <Example title="Values" description="A row that shows a value puts it in ItemActions." layout="column">
        <ItemGroup title="About">
          <Item>
            <ItemContent>
              <ItemTitle>Version</ItemTitle>
            </ItemContent>
            <ItemActions>
              <ItemDescription>Sample 2.1.0</ItemDescription>
            </ItemActions>
          </Item>
          <Item>
            <ItemContent>
              <ItemTitle>Status</ItemTitle>
            </ItemContent>
            <ItemActions>
              <Badge variant="tinted" tone="success">Up to date</Badge>
            </ItemActions>
          </Item>
        </ItemGroup>
      </Example>

      <Example title="With media" description="An icon only when it adds information, such as a file's type." layout="column">
        <ItemGroup title="Sample files">
          <Item>
            <ItemMedia>
              <Icon name="file-text" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Notes.txt</ItemTitle>
              <ItemDescription>Text, edited today</ItemDescription>
            </ItemContent>
          </Item>
          <Item>
            <ItemMedia>
              <Icon name="image" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Cover.png</ItemTitle>
              <ItemDescription>Image, edited yesterday</ItemDescription>
            </ItemContent>
          </Item>
          <Item>
            <ItemMedia>
              <Icon name="film" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Walkthrough.mp4</ItemTitle>
              <ItemDescription>Video, edited last week</ItemDescription>
            </ItemContent>
          </Item>
        </ItemGroup>
      </Example>

      <Example title="Disabled" layout="column">
        <ItemGroup>
          <Item onClick={() => undefined} disabled>
            <ItemContent>
              <ItemTitle>Delete workspace</ItemTitle>
              <ItemDescription>Only owners can delete it.</ItemDescription>
            </ItemContent>
          </Item>
        </ItemGroup>
      </Example>
    </>
  )
}

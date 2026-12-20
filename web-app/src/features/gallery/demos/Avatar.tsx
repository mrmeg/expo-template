import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@mrmeg/web-ui'
import { Avatar, AvatarGroup } from '@mrmeg/web-ui/kit/Avatar'
import { Badge } from '@mrmeg/web-ui/kit/Badge'

import { Example } from '../Example'

/** Bytes that are not an image: the load fails without a network request, so the fallback stays. */
const BROKEN_IMAGE = 'data:image/png;base64,AAAA'

export default function AvatarDemo() {
  return (
    <>
      <Example title="Sizes" description="sm 32, md 40, lg 48, or a diameter in px. The initials scale with it.">
        <Avatar name="Sample user" size="sm" />
        <Avatar name="Sample user" size="md" />
        <Avatar name="Sample user" size="lg" />
        <Avatar name="Sample user" size={64} />
      </Example>

      <Example title="Shapes" description="A circle, or a square with corners a quarter of its size.">
        <Avatar name="Sample user" shape="circle" />
        <Avatar name="Sample user" shape="square" />
        <Avatar name="Sample user" shape="square" size="lg" />
      </Example>

      <Example title="Fallbacks" description="The image, then the initials while it loads or if it fails, then an icon when there is no name.">
        <Avatar src="/email/logo.png" name="Template mark" size="lg" />
        <Avatar src={BROKEN_IMAGE} name="Broken image" size="lg" />
        <Avatar name="Sample user" size="lg" />
        <Avatar size="lg" />
        <Avatar icon="users" label="Sample team" size="lg" shape="square" />
      </Example>

      <Example title="Group" description="Overlapping, each ringed in the page's background. Past max, the rest fold into a count.">
        <AvatarGroup max={3}>
          <Avatar name="Sample user" />
          <Avatar name="Example account" />
          <Avatar name="Test member" />
          <Avatar name="Demo team" />
          <Avatar name="Guest" />
        </AvatarGroup>
        <AvatarGroup size="sm" shape="square">
          <Avatar name="Sample user" />
          <Avatar name="Example account" />
          <Avatar src="/email/logo.png" name="Template mark" />
        </AvatarGroup>
      </Example>

      <Example title="In a row" description="Sample members." layout="column">
        <ItemGroup>
          <Item>
            <ItemMedia>
              <Avatar name="Sample user" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Sample user</ItemTitle>
              <ItemDescription>sample@example.com</ItemDescription>
            </ItemContent>
            <Badge variant="secondary">Owner</Badge>
          </Item>
          <Item>
            <ItemMedia>
              <Avatar name="Guest" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Guest</ItemTitle>
              <ItemDescription>guest@example.com</ItemDescription>
            </ItemContent>
            <Badge variant="outline">Invited</Badge>
          </Item>
        </ItemGroup>
      </Example>
    </>
  )
}

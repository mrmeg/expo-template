import { createFileRoute, Link } from '@tanstack/react-router'

import { Button, Checkbox, Item, ItemChevron, ItemContent, ItemDescription, ItemGroup, ItemTitle, notify, Page, PageHeader, Section, TextInput } from '~/kit'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <Page>
      <PageHeader title="Explore" description="The kit's components, drawn with DOM elements." />
      <Section title="Buttons">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button onClick={() => notify.success('Saved')}>Default</Button>
          <Button preset="secondary">Secondary</Button>
          <Button preset="outline">Outline</Button>
          <Button preset="ghost">Ghost</Button>
          <Button preset="destructive">Delete</Button>
          <Button preset="link">Link</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
        </div>
      </Section>
      <Section title="Fields">
        <TextInput label="Email" placeholder="you@example.com" helperText="We only use it to sign you in." />
        <TextInput label="Password" secure errorText="Enter your password." />
        <Checkbox label="Remember this device" description="Stay signed in for 30 days." />
      </Section>
      <ItemGroup title="Rows">
        <Item asChild>
          <Link to="/">
            <ItemContent>
              <ItemTitle>Edit profile</ItemTitle>
              <ItemDescription>Name, photo and email</ItemDescription>
            </ItemContent>
            <ItemChevron />
          </Link>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle>Version</ItemTitle>
          </ItemContent>
        </Item>
      </ItemGroup>
    </Page>
  )
}

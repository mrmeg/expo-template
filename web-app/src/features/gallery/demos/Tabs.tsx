import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle, Text } from '@mrmeg/web-ui'
import { Tabs, TabsContent, TabsList, TabsTrigger, TabsTriggerText } from '@mrmeg/web-ui/kit/Tabs'

import { Example } from '../Example'

export default function TabsDemo() {
  return (
    <>
      <Example title="Underline" description="The selected tab is marked with a bar. The arrow keys move between tabs." layout="column">
        <Tabs defaultValue="day">
          <TabsList aria-label="Range">
            <TabsTrigger value="day">Day</TabsTrigger>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
          </TabsList>
          <TabsContent value="day">
            <Text tone="dim">Today&apos;s activity.</Text>
          </TabsContent>
          <TabsContent value="week">
            <Text tone="dim">This week&apos;s activity.</Text>
          </TabsContent>
          <TabsContent value="month">
            <Text tone="dim">This month&apos;s activity.</Text>
          </TabsContent>
        </Tabs>
      </Example>

      <Example title="Pill" description="The selected tab is raised out of a muted track." layout="column">
        <Tabs defaultValue="week" variant="pill">
          <TabsList aria-label="Range">
            <TabsTrigger value="day">Day</TabsTrigger>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
          </TabsList>
        </Tabs>
      </Example>

      <Example title="Sizes" layout="column">
        <Tabs defaultValue="list" variant="pill" size="sm">
          <TabsList aria-label="View, small">
            <TabsTrigger value="list">List</TabsTrigger>
            <TabsTrigger value="grid">Grid</TabsTrigger>
            <TabsTrigger value="map">Map</TabsTrigger>
          </TabsList>
        </Tabs>
        <Tabs defaultValue="list" variant="pill" size="md">
          <TabsList aria-label="View, medium">
            <TabsTrigger value="list">List</TabsTrigger>
            <TabsTrigger value="grid">Grid</TabsTrigger>
            <TabsTrigger value="map">Map</TabsTrigger>
          </TabsList>
        </Tabs>
      </Example>

      <Example title="With icons, and a disabled tab" layout="column">
        <Tabs defaultValue="list" size="sm">
          <TabsList aria-label="Layout">
            <TabsTrigger value="list" icon="list">List</TabsTrigger>
            <TabsTrigger value="grid" icon="layout-grid">Grid</TabsTrigger>
            <TabsTrigger value="map" icon="map-pin" disabled>Map</TabsTrigger>
          </TabsList>
        </Tabs>
      </Example>

      <Example title="A long label" description="TabsTriggerText cuts a label that does not fit to one line." layout="column">
        <div style={{ maxWidth: 320 }}>
          <Tabs defaultValue="open" variant="pill" size="sm">
            <TabsList aria-label="Requests">
              <TabsTrigger value="open"><TabsTriggerText>Open requests</TabsTriggerText></TabsTrigger>
              <TabsTrigger value="waiting"><TabsTriggerText>Waiting on the customer</TabsTriggerText></TabsTrigger>
              <TabsTrigger value="closed"><TabsTriggerText>Closed</TabsTriggerText></TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </Example>

      <Example title="In a page" description="Each tab holds its own panel." layout="column">
        <Tabs defaultValue="account" variant="pill">
          <Tabs.List aria-label="Settings">
            <Tabs.Trigger value="account">Account</Tabs.Trigger>
            <Tabs.Trigger value="billing">Billing</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="account">
            <ItemGroup>
              <Item>
                <ItemContent>
                  <ItemTitle>Email</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <ItemDescription>sample@example.com</ItemDescription>
                </ItemActions>
              </Item>
              <Item>
                <ItemContent>
                  <ItemTitle>Language</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <ItemDescription>English</ItemDescription>
                </ItemActions>
              </Item>
            </ItemGroup>
          </Tabs.Content>
          <Tabs.Content value="billing">
            <ItemGroup>
              <Item>
                <ItemContent>
                  <ItemTitle>Plan</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <ItemDescription>Free</ItemDescription>
                </ItemActions>
              </Item>
            </ItemGroup>
          </Tabs.Content>
        </Tabs>
      </Example>
    </>
  )
}

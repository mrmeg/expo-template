/**
 * The Settings sample screen for `/looks/$id` (`client/showcase/looks/SettingsSample.tsx`).
 */
import { useState } from 'react'

import type { SampleScreen } from '@/client/showcase/looks/context'

import {
  Avatar,
  Badge,
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemTitle,
  SegmentedControl,
  Switch,
  Text,
  TextInput,
} from '@mrmeg/web-ui'

import { ActionButton, ListPanel, MockTabBar, SampleFrame, ScreenHeader, SectionLabel } from './SampleParts'
import styles from './SettingsSample.module.css'

const APPEARANCE = ['System', 'Light', 'Dark']

export function SettingsSample({
  className,
  onNavigate,
}: {
  className?: string
  onNavigate?: (screen: SampleScreen) => void
}) {
  const [name, setName] = useState('Sam Rivera')
  const [email, setEmail] = useState('hello@example.com')
  const [notifications, setNotifications] = useState(true)
  const [digest, setDigest] = useState(false)
  const [appearance, setAppearance] = useState('System')

  return (
    <SampleFrame screen="settings" className={className}>
      <ScreenHeader title="Settings" />

      <div className={styles.body}>
        <div className={styles.account}>
          <Avatar name={name} size={48} />
          <div className={styles.accountText}>
            <Text size="body" weight="semibold" truncate>{name}</Text>
            <Text size="base" tone="dim" truncate>{email}</Text>
          </div>
          <Badge variant="outline">Pro</Badge>
        </div>

        <div className={styles.fields}>
          <SectionLabel>Profile</SectionLabel>
          <TextInput
            label="Display name"
            value={name}
            onChange={event => setName(event.target.value)}
            autoCapitalize="words"
          />
          <TextInput
            label="Email"
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            helperText="We never share it."
            autoCapitalize="none"
          />
        </div>

        <div className={styles.section}>
          <div className={styles.gutter}>
            <SectionLabel>Preferences</SectionLabel>
          </div>
          <ListPanel>
            <ItemGroup>
              <Item>
                <ItemContent>
                  <ItemTitle id="sample-notifications">Notifications</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Switch
                    aria-labelledby="sample-notifications"
                    checked={notifications}
                    onCheckedChange={setNotifications}
                  />
                </ItemActions>
              </Item>
              <Item>
                <ItemContent>
                  <ItemTitle id="sample-digest">Weekly digest</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Switch
                    aria-labelledby="sample-digest"
                    checked={digest}
                    onCheckedChange={setDigest}
                  />
                </ItemActions>
              </Item>
              <Item>
                <ItemContent>
                  <ItemTitle id="sample-appearance">Appearance</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <div className={styles.appearance}>
                    <SegmentedControl
                      aria-labelledby="sample-appearance"
                      values={APPEARANCE}
                      value={appearance}
                      onValueChange={setAppearance}
                    />
                  </div>
                </ItemActions>
              </Item>
            </ItemGroup>
          </ListPanel>
        </div>

        <div className={styles.actions}>
          <div className={styles.buttonRow}>
            <ActionButton text="Save changes" size="sm" onClick={() => {}} />
            <ActionButton text="Cancel" preset="outline" size="sm" onClick={() => {}} />
          </div>
          <ActionButton text="Delete account" preset="ghost" size="sm" tone="destructive" onClick={() => {}} />
        </div>
      </div>

      <div className={styles.spacer} />
      <MockTabBar active="settings" onNavigate={onNavigate} />
    </SampleFrame>
  )
}

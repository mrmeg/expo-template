import { useState } from 'react'

import {
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  RadioGroup,
  RadioGroupItem,
  Switch,
  ThemeSelector,
} from '@mrmeg/web-ui'

import styles from './SettingsPage.module.css'

const QUALITY_OPTIONS = [
  { value: 'low', label: 'Low (360p)' },
  { value: 'medium', label: 'Medium (720p)' },
  { value: 'high', label: 'High (1080p)' },
]

export function SettingsPage() {
  const [notifications, setNotifications] = useState(true)
  const [biometrics, setBiometrics] = useState(false)
  const [autoUpdate, setAutoUpdate] = useState(true)
  const [quality, setQuality] = useState('high')

  return (
    <div className={styles.screen} data-testid="settings-screen">
      <ItemGroup title="Account">
        <Item onClick={() => window.alert('Edit profile')}>
          <ItemContent>
            <ItemTitle className={styles.rowTitle}>Edit profile</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ItemChevron />
          </ItemActions>
        </Item>
        <Item onClick={() => window.alert('Change password')}>
          <ItemContent>
            <ItemTitle className={styles.rowTitle}>Change password</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ItemChevron />
          </ItemActions>
        </Item>
        <Item onClick={() => window.alert('Privacy')}>
          <ItemContent>
            <ItemTitle className={styles.rowTitle}>Privacy</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ItemDescription>Public</ItemDescription>
            <ItemChevron />
          </ItemActions>
        </Item>
      </ItemGroup>

      <ItemGroup
        title="Preferences"
        footer="Receive push notifications for important updates."
      >
        <Item>
          <ItemContent>
            <ItemTitle id="demo-settings-theme" className={styles.rowTitle}>Theme</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ThemeSelector aria-labelledby="demo-settings-theme" />
          </ItemActions>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle id="demo-settings-notifications" className={styles.rowTitle}>Notifications</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Switch
              aria-labelledby="demo-settings-notifications"
              checked={notifications}
              onCheckedChange={setNotifications}
            />
          </ItemActions>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle id="demo-settings-biometrics" className={styles.rowTitle}>Biometric login</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Switch
              aria-labelledby="demo-settings-biometrics"
              checked={biometrics}
              onCheckedChange={setBiometrics}
            />
          </ItemActions>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle id="demo-settings-autoupdate" className={styles.rowTitle}>Auto-update</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Switch
              aria-labelledby="demo-settings-autoupdate"
              checked={autoUpdate}
              onCheckedChange={setAutoUpdate}
            />
          </ItemActions>
        </Item>
      </ItemGroup>

      <ItemGroup title="Streaming quality">
        <div className={styles.radioRow}>
          <RadioGroup
            aria-label="Quality"
            value={quality}
            onValueChange={setQuality}
          >
            {QUALITY_OPTIONS.map(option => (
              <RadioGroupItem
                key={option.value}
                value={option.value}
                label={option.label}
              />
            ))}
          </RadioGroup>
        </div>
      </ItemGroup>

      <ItemGroup title="About">
        <Item>
          <ItemContent>
            <ItemTitle className={styles.rowTitle}>Version</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ItemDescription>2.1.0</ItemDescription>
          </ItemActions>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle className={styles.rowTitle}>Build</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ItemDescription>2025.03.14</ItemDescription>
          </ItemActions>
        </Item>
      </ItemGroup>

      <ItemGroup title="Danger zone">
        <Item onClick={() => window.alert('Delete account?')}>
          <ItemContent>
            <ItemTitle className={styles.destructive}>Delete account</ItemTitle>
          </ItemContent>
        </Item>
      </ItemGroup>
    </div>
  )
}

import {
  Avatar,
  Badge,
  Button,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  SectionHeader,
} from '@mrmeg/web-ui'

import styles from './ProfilePage.module.css'

const CONTACT_ITEMS = [
  { label: 'Email', value: 'alex@example.com' },
  { label: 'Phone', value: '+1 (555) 123-4567' },
  { label: 'Location', value: 'San Francisco, CA' },
]

const SETTINGS_ITEMS = [
  { label: 'Notifications', alert: 'Notifications' },
  { label: 'Privacy', alert: 'Privacy' },
  { label: 'Help and support', alert: 'Help' },
]

export function ProfilePage() {
  return (
    <div className={styles.screen} data-testid="profile-screen">
      <div className={styles.hero}>
        <div className={styles.avatar}>
          <Avatar name="Alex Rivera" size={88} />
        </div>
        <SectionHeader
          as="h1"
          align="center"
          title="Alex Rivera"
          description="Senior Product Designer"
        />
        <Badge variant="outline" className={styles.badge}>
          Pro member
        </Badge>
      </div>

      <div className={styles.actions}>
        <Button
          preset="default"
          size="lg"
          onClick={() => window.alert('Edit profile')}
          className={styles.actionButton}
        >
          Edit profile
        </Button>
        <Button
          preset="outline"
          size="lg"
          onClick={() => window.alert('Share')}
          className={styles.actionButton}
        >
          Share
        </Button>
      </div>

      <ItemGroup title="Contact">
        {CONTACT_ITEMS.map(item => (
          <Item key={item.label}>
            <ItemContent>
              <ItemTitle className={styles.rowTitle}>{item.label}</ItemTitle>
            </ItemContent>
            <ItemActions>
              <ItemDescription>{item.value}</ItemDescription>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>

      <ItemGroup title="Settings">
        {SETTINGS_ITEMS.map(item => (
          <Item key={item.label} onClick={() => window.alert(item.alert)}>
            <ItemContent>
              <ItemTitle className={styles.rowTitle}>{item.label}</ItemTitle>
            </ItemContent>
            <ItemActions>
              <ItemChevron />
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </div>
  )
}

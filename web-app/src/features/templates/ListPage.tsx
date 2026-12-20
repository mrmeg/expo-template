import { useMemo, useState } from 'react'

import {
  Avatar,
  Badge,
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  TextInput,
} from '@mrmeg/web-ui'

import styles from './ListPage.module.css'

interface Contact {
  id: string
  name: string
  role: string
  status: 'online' | 'offline' | 'away'
}

const STATUS_TONE = { online: 'success', away: 'warning', offline: 'neutral' } as const

const STATUS_LABEL: Record<Contact['status'], string> = {
  online: 'Online',
  away: 'Away',
  offline: 'Offline',
}

const ALL_CONTACTS: Contact[] = [
  { id: '1', name: 'Emma Wilson', role: 'Engineering lead', status: 'online' },
  { id: '2', name: 'James Chen', role: 'Product designer', status: 'online' },
  { id: '3', name: 'Sofia Rodriguez', role: 'Frontend developer', status: 'away' },
  { id: '4', name: 'Liam Patel', role: 'Backend engineer', status: 'offline' },
  { id: '5', name: 'Olivia Kim', role: 'UX researcher', status: 'online' },
  { id: '6', name: 'Noah Thompson', role: 'DevOps engineer', status: 'offline' },
  { id: '7', name: 'Ava Martinez', role: 'Data scientist', status: 'away' },
  { id: '8', name: 'Ethan Brown', role: 'Mobile developer', status: 'online' },
]

export function ListPage() {
  const [query, setQuery] = useState('')

  const contacts = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    if (!trimmed) return ALL_CONTACTS
    return ALL_CONTACTS.filter(
      c => c.name.toLowerCase().includes(trimmed) || c.role.toLowerCase().includes(trimmed),
    )
  }, [query])

  return (
    <div className={styles.screen} data-testid="list-screen">
      <div className={styles.searchContainer}>
        <TextInput
          placeholder="Search contacts"
          aria-label="Search contacts"
          leftIcon="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
      </div>

      {contacts.length === 0 ? (
        <EmptyState
          icon="users"
          title="No contacts found"
          description="Try a different name or role."
        />
      ) : (
        <ItemGroup data-testid="list-screen-list">
          {contacts.map(item => (
            <Item
              key={item.id}
              onClick={() => window.alert(item.name)}
              aria-label={`${item.name}, ${item.role}, ${STATUS_LABEL[item.status]}`}
            >
              <ItemMedia>
                <Avatar name={item.name} size={40} />
              </ItemMedia>
              <ItemContent>
                <ItemTitle className={styles.rowTitle}>{item.name}</ItemTitle>
                <ItemDescription>{item.role}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge variant="tinted" tone={STATUS_TONE[item.status]}>
                  {STATUS_LABEL[item.status]}
                </Badge>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  )
}

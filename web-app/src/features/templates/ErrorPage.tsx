import { useState } from 'react'

import { Button, Icon, Text, ToggleGroup, ToggleGroupItem, type IconName } from '@mrmeg/web-ui'

import styles from './ErrorPage.module.css'

type ErrorVariant = 'not-found' | 'offline' | 'maintenance' | 'permission-denied' | 'generic'

const VARIANTS: { key: ErrorVariant; label: string }[] = [
  { key: 'not-found', label: 'Not found' },
  { key: 'offline', label: 'Offline' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'permission-denied', label: 'Permission' },
  { key: 'generic', label: 'Generic' },
]

const VARIANT_DEFAULTS: Record<ErrorVariant, { icon: IconName; title: string; description: string }> = {
  'not-found': {
    icon: 'search',
    title: 'Page not found',
    description: "The page you're looking for doesn't exist or has been moved.",
  },
  'offline': {
    icon: 'wifi-off',
    title: "You're offline",
    description: 'Check your internet connection and try again.',
  },
  'maintenance': {
    icon: 'wrench',
    title: 'Under maintenance',
    description: "We're making improvements. We'll be back shortly.",
  },
  'permission-denied': {
    icon: 'shield-off',
    title: 'Access restricted',
    description: "You don't have permission to view this page.",
  },
  'generic': {
    icon: 'circle-exclamation-point',
    title: 'Something went wrong',
    description: 'An unexpected error occurred. Please try again.',
  },
}

export function ErrorPage() {
  const [variant, setVariant] = useState<ErrorVariant>('generic')
  const defaults = VARIANT_DEFAULTS[variant]

  return (
    <div className={styles.screen} data-testid="error-screen">
      <div className={styles.picker}>
        <ToggleGroup
          type="single"
          variant="chip"
          size="lg"
          value={variant}
          onValueChange={(next) => {
            if (next) setVariant(next as ErrorVariant)
          }}
          aria-label="Error type"
        >
          {VARIANTS.map(v => (
            <ToggleGroupItem key={v.key} value={v.key}>
              {v.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className={styles.spacer} />

      <div className={styles.body}>
        <Icon name={defaults.icon} size={48} className={styles.icon} />
        <Text as="h1" semantic="subheading" weight="semibold" align="center" className={styles.title}>
          {defaults.title}
        </Text>
        <Text size="base" tone="dim" align="center" className={styles.description}>
          {defaults.description}
        </Text>

        {variant === 'maintenance' && (
          <Text size="sm" tone="dim" align="center" className={styles.estimatedReturn}>
            Back by 3:00 PM EST
          </Text>
        )}

        <div className={styles.actions}>
          <Button onClick={() => window.alert(`"Try again" pressed in the "${variant}" state`)}>
            Try again
          </Button>
          <Button preset="ghost" onClick={() => window.alert('Navigate home')}>
            Go home
          </Button>
        </div>
      </div>

      <div className={styles.spacer} />
    </div>
  )
}

import { Button, SectionHeader, Separator, Text } from '@mrmeg/web-ui'

import styles from './WelcomePage.module.css'

const SOCIAL_PROVIDERS = [
  { label: 'Continue with Google', alert: 'Google' },
  { label: 'Continue with GitHub', alert: 'GitHub' },
]

export function WelcomePage() {
  return (
    <div className={styles.screen} data-testid="welcome-screen">
      <div className={styles.spacer} />

      <div className={styles.hero}>
        <SectionHeader
          as="h1"
          align="center"
          title="Welcome"
          description="Sign in or create an account to continue."
        />
      </div>

      <div className={styles.actions}>
        <div className={styles.social}>
          {SOCIAL_PROVIDERS.map(provider => (
            <Button
              key={provider.label}
              preset="outline"
              size="lg"
              fullWidth
              onClick={() => window.alert(provider.alert)}
            >
              {provider.label}
            </Button>
          ))}
        </div>

        <div className={styles.separatorRow}>
          <Separator className={styles.separatorLine} />
          <Text as="span" size="sm" tone="dim">or</Text>
          <Separator className={styles.separatorLine} />
        </div>

        <Button
          preset="default"
          size="lg"
          fullWidth
          onClick={() => window.alert('Sign up')}
        >
          Create an account
        </Button>

        <Button
          preset="ghost"
          size="lg"
          fullWidth
          onClick={() => window.alert('Sign in')}
        >
          I already have an account
        </Button>

        <Text size="xs" tone="dim" align="center" className={styles.footerText}>
          By continuing, you agree to our Terms of Service and Privacy Policy.
        </Text>
      </div>
    </div>
  )
}

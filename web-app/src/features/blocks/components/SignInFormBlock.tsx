import { useId, useState, type CSSProperties, type FormEvent } from 'react'

import { Button, cx, Separator, Text, TextInput } from '@mrmeg/web-ui'

import styles from './SignInFormBlock.module.css'

export interface SignInFormSocialProvider {
  id: string
  label: string
}

export interface SignInFormBlockProps {
  title?: string
  description?: string
  submitLabel?: string
  onSubmit?: (values: { email: string; password: string }) => void
  socialProviders?: SignInFormSocialProvider[]
  onSocialPress?: (providerId: string) => void
  className?: string
  style?: CSSProperties
}

const DEFAULT_SOCIAL_PROVIDERS: SignInFormSocialProvider[] = [
  { id: 'apple', label: 'Continue with Apple' },
  { id: 'google', label: 'Continue with Google' },
]

export function SignInFormBlock({
  title = 'Welcome back',
  description = 'Sign in to continue to your workspace.',
  submitLabel = 'Sign in',
  onSubmit,
  socialProviders = DEFAULT_SOCIAL_PROVIDERS,
  onSocialPress,
  className,
  style,
}: SignInFormBlockProps) {
  const emailId = useId()
  const passwordId = useId()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    onSubmit?.({ email, password })
  }

  return (
    <div className={cx(styles.container, className)} style={style}>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.heading}>
          <Text as="h3" size="lg" weight="bold" align="center">
            {title}
          </Text>
          {description && (
            <Text size="sm" tone="dim" align="center">
              {description}
            </Text>
          )}
        </div>

        <TextInput
          id={emailId}
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChange={event => setEmail(event.target.value)}
          type="email"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect="off"
        />

        <TextInput
          id={passwordId}
          label="Password"
          placeholder="••••••••"
          value={password}
          onChange={event => setPassword(event.target.value)}
          secure
          autoCapitalize="none"
          autoComplete="current-password"
        />

        <Button type="submit" fullWidth>
          {submitLabel}
        </Button>

        {socialProviders.length > 0 && (
          <>
            <Separator className={styles.separator} />
            <div className={styles.social}>
              {socialProviders.map(provider => (
                <Button
                  key={provider.id}
                  preset="outline"
                  fullWidth
                  onClick={() => onSocialPress?.(provider.id)}
                >
                  {provider.label}
                </Button>
              ))}
            </div>
          </>
        )}
      </form>
    </div>
  )
}

/**
 * The shell every auth form draws, flat on the page (no card), as the Expo
 * app's `AuthFormCard` does: a title and description, the flow's error above
 * the fields, the fields, and a footer row of links to the other views.
 *
 * With `onSubmit` it is a `<form>` (Enter submits, the browser offers saved
 * passwords); without, a plain block for the success screens.
 *
 * Focus: `focusOnMount` moves focus to the title when the flow switches
 * views, so a keyboard or screen reader user lands on the new form instead of
 * the page body. A flow error takes focus only when nothing holds it (the
 * pressed button was disabled while the request ran), so typing is never
 * interrupted.
 */
import { useEffect, useId, useRef, type FormEventHandler, type ReactNode } from 'react'

import { Text } from '~/kit'

import styles from './AuthForm.module.css'

export interface AuthFormProps {
  title: ReactNode
  description?: ReactNode
  /** The flow's message for this form, above the fields. */
  error?: string
  footer?: ReactNode
  onSubmit?: FormEventHandler<HTMLFormElement>
  /** Moves focus to the title on mount: set when the flow switched to this view. */
  focusOnMount?: boolean
  /** The title's element: the page's heading when signed out, a section's inside the account. @default "h1" */
  titleAs?: 'h1' | 'h2'
  children?: ReactNode
  'data-testid'?: string
}

export function AuthForm({ title, description, error, footer, onSubmit, focusOnMount = false, titleAs = 'h1', children, ...rest }: AuthFormProps) {
  const id = useId()
  const titleId = `${id}-title`
  const errorRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (focusOnMount) document.getElementById(titleId)?.focus()
  }, [focusOnMount, titleId])

  useEffect(() => {
    if (!error) return
    const active = document.activeElement
    if (active === null || active === document.body) errorRef.current?.focus()
  }, [error])

  const body = (
    <>
      <div className={styles.header}>
        <Text as={titleAs} semantic={titleAs === 'h1' ? 'heading' : 'subheading'} id={titleId} tabIndex={-1} className={styles.title}>
          {title}
        </Text>
        {description !== undefined && description !== '' && <Text tone="dim">{description}</Text>}
      </div>
      {error ? (
        <p ref={errorRef} role="alert" tabIndex={-1} className={styles.error}>
          {error}
        </p>
      ) : null}
      <div className={styles.fields}>{children}</div>
      {footer !== undefined && footer !== null && footer !== false && <div className={styles.footer}>{footer}</div>}
    </>
  )

  if (onSubmit === undefined) {
    return (
      <section className={styles.form} aria-labelledby={titleId} data-testid={rest['data-testid']}>
        {body}
      </section>
    )
  }
  return (
    <form className={styles.form} aria-labelledby={titleId} onSubmit={onSubmit} noValidate data-testid={rest['data-testid']}>
      {body}
    </form>
  )
}

/** A line of text with an inline action: "Don't have an account? Sign up". */
export function AuthPrompt({ children }: { children: ReactNode }) {
  return <p className={styles.prompt}>{children}</p>
}

/** The "or" rule above the social buttons. */
export function AuthDivider({ label }: { label: string }) {
  return (
    <div className={styles.divider}>
      <span>{label}</span>
    </div>
  )
}

/**
 * Copyable code block (`client/showcase/CodeSnippet.tsx`).
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cx, Icon } from '@mrmeg/web-ui'

import styles from './CodeSnippet.module.css'

export interface CodeSnippetProps {
  label: string
  code: string
  testID?: string
}

export function CodeSnippet({ label, code, testID }: CodeSnippetProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current)
    }
  }, [])

  async function handleCopy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      if (timer.current !== null) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard unavailable in restricted contexts.
    }
  }

  const multiline = code.includes('\n')

  return (
    <div className={styles.wrapper} data-testid={testID}>
      <div className={styles.header}>
        <span className={styles.label}>{label}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={t('web.gallery.copyAriaLabel', { label: label.toLowerCase() })}
          data-testid={testID !== undefined ? `${testID}-copy` : undefined}
          className={styles.copy}
        >
          <Icon
            name={copied ? 'check' : 'copy'}
            size={13}
            className={copied ? styles.copiedIcon : undefined}
          />
          <span>{copied ? t('web.gallery.copied') : t('web.gallery.copy')}</span>
        </button>
      </div>
      {multiline ? (
        <div
          className={cx(styles.block, styles.blockScroll)}
          tabIndex={0}
          role="group"
          aria-label={`${label} code`}
        >
          <pre className={cx(styles.code, styles.codeMultiline)}>
            <code>{code}</code>
          </pre>
        </div>
      ) : (
        <div className={styles.block}>
          <pre className={cx(styles.code, styles.codeSingle)}>
            <code>{code}</code>
          </pre>
        </div>
      )}
    </div>
  )
}

/**
 * Copyable code block matching `client/showcase/CodeSnippet.tsx`.
 */
import { useEffect, useRef, useState } from 'react'

import { Icon, Text } from '@mrmeg/web-ui'

import styles from './CodeSnippet.module.css'

export interface CodeSnippetProps {
  label: string
  code: string
  testId?: string
}

export function CodeSnippet({ label, code, testId }: CodeSnippetProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current)
  }, [])

  const copy = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true)
      if (timer.current !== null) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    }).catch(() => {})
  }

  return (
    <div className={styles.wrapper} data-testid={testId}>
      <div className={styles.header}>
        <Text semantic="eyebrow" tone="dim">{label}</Text>
        <button
          type="button"
          className={styles.copy}
          aria-label={`Copy ${label.toLowerCase()}`}
          data-testid={testId ? `${testId}-copy` : undefined}
          onClick={copy}
        >
          <Icon name={copied ? 'check' : 'copy'} size={13} className={copied ? styles.copiedIcon : undefined} />
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      {code.includes('\n')
        ? (
            <div className={styles.block} tabIndex={0} role="group" aria-label={`${label} code`}>
              <pre className={styles.pre}>
                <code className={styles.code}>{code}</code>
              </pre>
            </div>
          )
        : (
            <div className={styles.block}>
              <code className={styles.single}>{code}</code>
            </div>
          )}
    </div>
  )
}

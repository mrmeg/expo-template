import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cx, Icon, Text } from '@mrmeg/web-ui'

import styles from './CodeSnippet.module.css'

export interface CodeSnippetProps {
  label: string
  code: string
  'data-testid'?: string
}

export function CodeSnippet({ label, code, 'data-testid': testId }: CodeSnippetProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current)
  }, [])

  const handleCopy = useCallback(() => {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true)
      if (timer.current !== null) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1800)
    }).catch(() => {})
  }, [code])

  const multiline = code.includes('\n')

  return (
    <div className={styles.wrapper} data-testid={testId}>
      <div className={styles.header}>
        <Text as="span" semantic="eyebrow">{label}</Text>
        <button
          type="button"
          className={styles.copy}
          onClick={handleCopy}
          aria-label={t('web.blocks.copyLabel', { label: label.toLowerCase() })}
          data-testid={testId ? `${testId}-copy` : undefined}
        >
          <Icon
            name={copied ? 'check' : 'copy'}
            size={13}
            className={copied ? styles.copiedIcon : undefined}
          />
          <span>{copied ? t('web.blocks.copied') : t('web.blocks.copy')}</span>
        </button>
      </div>
      <pre
        className={cx(styles.block, multiline ? styles.blockMulti : styles.blockSingle)}
        tabIndex={multiline ? 0 : undefined}
        aria-label={multiline ? `${label} code` : undefined}
      >
        <code>{code}</code>
      </pre>
    </div>
  )
}

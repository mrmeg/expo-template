import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'

import { cx, Icon, IconButton, Text } from '@mrmeg/web-ui'

import styles from './ChatPage.module.css'

type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read'

interface ChatMessage {
  id: string
  text: string
  /** Minutes since midnight on the message day (keeps initial render hydration-safe). */
  day: string
  minutes: number
  isMine: boolean
  status?: MessageStatus
}

const GROUP_THRESHOLD_MIN = 5

const INITIAL_MESSAGES: ChatMessage[] = [
  { id: '1', text: 'Hey! Are we still on for the design review this afternoon?', day: 'Today', minutes: 9 * 60 + 5, isMine: false, status: 'read' },
  { id: '2', text: "Yes, 3pm works for me. I'll share the Figma link beforehand.", day: 'Today', minutes: 9 * 60 + 7, isMine: true, status: 'read' },
  { id: '3', text: "Perfect. I've updated the component library with the new tokens.", day: 'Today', minutes: 9 * 60 + 12, isMine: false, status: 'read' },
  { id: '4', text: 'Nice! Did you get the spacing issue on the cards sorted out?', day: 'Today', minutes: 9 * 60 + 14, isMine: true, status: 'read' },
  { id: '5', text: 'Yep, radiusMd is 6 now and cards use radiusLg at 8. Looks way cleaner.', day: 'Today', minutes: 9 * 60 + 16, isMine: false, status: 'delivered' },
  { id: '6', text: 'Awesome. I also pushed the dark mode fixes for the toggle components.', day: 'Today', minutes: 10 * 60 + 30, isMine: true, status: 'delivered' },
  { id: '7', text: 'Saw that! The accent color on the active tabs is much better now.', day: 'Today', minutes: 10 * 60 + 33, isMine: false, status: 'delivered' },
  { id: '8', text: 'One thing - the shadow on web still returns an empty object right?', day: 'Today', minutes: 11 * 60 + 45, isMine: false, status: 'sent' },
  { id: '9', text: 'Correct, boxShadow crashes RN Web so we skip it there.', day: 'Today', minutes: 11 * 60 + 47, isMine: true, status: 'sent' },
  { id: '10', text: "Makes sense. I'll add a note in the design docs.", day: 'Today', minutes: 11 * 60 + 48, isMine: false, status: 'sent' },
  { id: '11', text: 'Sounds good. Want to grab lunch before the review?', day: 'Today', minutes: 12 * 60 + 15, isMine: true, status: 'delivered' },
  { id: '12', text: 'Sure! Meet at the lobby at 12:30?', day: 'Today', minutes: 12 * 60 + 16, isMine: false, status: 'sending' },
]

function formatMinutes(totalMinutes: number): string {
  const hours24 = Math.floor(totalMinutes / 60) % 24
  const mins = totalMinutes % 60
  const period = hours24 >= 12 ? 'PM' : 'AM'
  const hours12 = hours24 % 12 || 12
  return `${hours12}:${String(mins).padStart(2, '0')} ${period}`
}

function shouldShowTimestamp(current: ChatMessage, previous: ChatMessage | undefined): boolean {
  if (!previous) return true
  if (current.isMine !== previous.isMine) return true
  return Math.abs(current.minutes - previous.minutes) >= GROUP_THRESHOLD_MIN
}

function makeId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

function StatusIndicator({ status }: { status?: MessageStatus }) {
  if (!status) return null
  if (status === 'sending') {
    return (
      <div className={styles.statusRow}>
        <Text as="span" size="xs" tone="dim">Sending…</Text>
      </div>
    )
  }
  if (status === 'sent') {
    return (
      <div className={styles.statusRow} aria-label="Sent">
        <Icon name="check" size={11} />
      </div>
    )
  }
  return (
    <div
      className={cx(styles.statusRow, status === 'read' && styles.statusRead)}
      aria-label={status === 'read' ? 'Read' : 'Delivered'}
    >
      <Icon name="check" size={11} />
      <Icon name="check" size={11} className={styles.doubleCheck} />
    </div>
  )
}

export function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES)
  const [inputText, setInputText] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, isTyping])

  useEffect(() => () => {
    if (typingTimer.current) clearTimeout(typingTimer.current)
    if (statusTimer.current) clearTimeout(statusTimer.current)
  }, [])

  const canSend = inputText.trim().length > 0

  const handleSend = useCallback(() => {
    const trimmed = inputText.trim()
    if (!trimmed) return
    const now = new Date()
    const newId = makeId()
    const nextMessage: ChatMessage = {
      id: newId,
      text: trimmed,
      day: 'Today',
      minutes: now.getHours() * 60 + now.getMinutes(),
      isMine: true,
      status: 'sending',
    }
    setMessages(prev => [...prev, nextMessage])
    setInputText('')

    statusTimer.current = setTimeout(() => {
      setMessages(prev => prev.map(m => (m.id === newId ? { ...m, status: 'sent' } : m)))
    }, 1000)

    setIsTyping(true)
    if (typingTimer.current) clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => {
      setIsTyping(false)
    }, 2000)
  }, [inputText])

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSend()
    }
  }

  return (
    <div className={styles.screen} data-testid="chat-screen">
      <div ref={listRef} className={styles.messages} role="log" aria-live="polite" aria-label="Messages">
        {messages.map((item, index) => {
          const prev = messages[index - 1]
          const showDay = !prev || prev.day !== item.day
          const showTime = shouldShowTimestamp(item, prev)
          return (
            <div key={item.id}>
              {showDay && (
                <div className={styles.dayRow}>
                  <span className={styles.dayPill}>{item.day}</span>
                </div>
              )}
              {showTime && !showDay && (
                <Text size="xs" className={styles.timestamp}>
                  {formatMinutes(item.minutes)}
                </Text>
              )}
              <div className={cx(styles.row, item.isMine ? styles.sentRow : styles.receivedRow)}>
                <div className={cx(styles.bubble, item.isMine ? styles.sentBubble : styles.receivedBubble)}>
                  {item.text}
                </div>
              </div>
              {item.isMine && <StatusIndicator status={item.status} />}
            </div>
          )
        })}

        {isTyping && (
          <div className={cx(styles.row, styles.receivedRow)} aria-label="Typing">
            <div className={cx(styles.bubble, styles.receivedBubble, styles.typingBubble)}>
              <span className={styles.typingDot} />
              <span className={styles.typingDot} />
              <span className={styles.typingDot} />
            </div>
          </div>
        )}
      </div>

      <div className={styles.inputBar}>
        <div className={styles.inputWrapper}>
          <textarea
            rows={1}
            placeholder="Message"
            aria-label="Message"
            value={inputText}
            onChange={event => setInputText(event.target.value)}
            onKeyDown={handleKeyDown}
            className={styles.composer}
          />
          <IconButton
            icon="arrow-up"
            preset="default"
            size="lg"
            label="Send message"
            onClick={handleSend}
            disabled={!canSend}
            className={styles.sendButton}
          />
        </div>
      </div>
    </div>
  )
}

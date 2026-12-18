/**
 * `Alert`: the Expo kit's imperative alert (`@mrmeg/expo-ui/components/Alert`),
 * drawn as the kit's `AlertDialog` instead of the browser's `confirm`, so the
 * button labels show and any number of buttons act. The shell draws it
 * (`<AlertHost />`).
 *
 *   Alert.show({
 *     title: 'Delete project?',
 *     message: 'The project and its files are removed. This cannot be undone.',
 *     buttons: [
 *       { text: 'Cancel', style: 'cancel' },
 *       { text: 'Delete project', style: 'destructive', onPress: remove },
 *     ],
 *   })
 *
 * One alert shows at a time. A second `show` waits until the first is
 * answered, because an alert is a decision and replacing it would drop one.
 *
 * One or two buttons sit in a row in the order given. Three or more stack, one
 * per row at full width, with `cancel` moved to the bottom, as a phone's alert
 * lays them out. `cancel` draws as a ghost button and takes focus when the
 * alert opens, `destructive` as a destructive one, and the last `default`
 * button is the filled one (any other `default` is outlined). A press closes
 * the alert, then runs the button's `onPress`.
 *
 * Escape answers with the `cancel` button when there is one, and with the only
 * button when there is just one. With several buttons and none of them
 * `cancel`, the choice is required and Escape does nothing. A press outside
 * never closes an alert.
 *
 * Without a `title`, the message is the alert's title and accessible name.
 * Name every button for its action: the `OK` default is the Expo API's, kept
 * for parity, not a label to ship.
 */
import { AlertDialog as AlertPrimitive } from 'radix-ui'
import { useSyncExternalStore } from 'react'

import styles from './Alert.module.css'
import { Button, type ButtonPreset } from './Button'
import {
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  DialogAfterExit,
  DialogFooter,
  DialogHeader,
} from './Dialog'

export type AlertButtonStyle = 'default' | 'cancel' | 'destructive'

export interface AlertButton {
  text: string
  onPress?: () => void
  /** @default "default" */
  style?: AlertButtonStyle
}

export interface AlertParams {
  title?: string
  message: string
  /** @default [{ text: "OK" }] */
  buttons?: AlertButton[]
}

interface AlertEntry {
  id: number
  title: string
  message: string
  buttons: AlertButton[]
  /** Answered: the alert is leaving, and the next waits for its exit to end. */
  closing: boolean
}

let queue: readonly AlertEntry[] = []
let sequence = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function close(id: number): void {
  queue = queue.map(entry => (entry.id === id && !entry.closing ? { ...entry, closing: true } : entry))
  emit()
}

function finish(id: number): void {
  queue = queue.filter(entry => entry.id !== id)
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function current(): AlertEntry | null {
  return queue[0] ?? null
}

export const Alert = {
  show({ title = '', message, buttons }: AlertParams): void {
    sequence += 1
    queue = [
      ...queue,
      { id: sequence, title, message, buttons: buttons === undefined || buttons.length === 0 ? [{ text: 'OK' }] : buttons, closing: false },
    ]
    emit()
  },
}

function presetFor(button: AlertButton, index: number, buttons: readonly AlertButton[]): ButtonPreset {
  if (button.style === 'cancel') return 'ghost'
  if (button.style === 'destructive') return 'destructive'
  const lastDefault = buttons.findLastIndex(candidate => (candidate.style ?? 'default') === 'default')
  return index === lastDefault ? 'default' : 'outline'
}

/** The button Escape presses, or none when the choice is required. */
function escapeButton(buttons: readonly AlertButton[]): AlertButton | undefined {
  return buttons.find(button => button.style === 'cancel') ?? (buttons.length === 1 ? buttons[0] : undefined)
}

/** Draws the alert `Alert.show` queued. Mounted once, by the shell. */
export function AlertHost() {
  const entry = useSyncExternalStore(subscribe, current, () => null)
  if (entry === null) return null
  return <AlertView key={entry.id} entry={entry} />
}

function AlertView({ entry }: { entry: AlertEntry }) {
  function answer(button: AlertButton): void {
    if (entry.closing) return
    close(entry.id)
    button.onPress?.()
  }

  const hasTitle = entry.title !== ''
  const stacked = entry.buttons.length >= 3
  const indexed = entry.buttons.map((button, index) => ({ button, index }))
  // Stacked, `cancel` goes last, below the choices, where a phone's alert puts it.
  const ordered = stacked
    ? [...indexed.filter(({ button }) => button.style !== 'cancel'), ...indexed.filter(({ button }) => button.style === 'cancel')]
    : indexed

  return (
    // Only a button or Escape closes it, both through `answer`.
    <AlertPrimitive.Root open={!entry.closing}>
      <AlertDialogContent
        onEscapeKeyDown={event => {
          event.preventDefault()
          const button = escapeButton(entry.buttons)
          if (button !== undefined) answer(button)
        }}
      >
        <DialogAfterExit onExit={() => finish(entry.id)} />
        <DialogHeader>
          <AlertDialogTitle>{hasTitle ? entry.title : entry.message}</AlertDialogTitle>
          {hasTitle && <AlertDialogDescription>{entry.message}</AlertDialogDescription>}
        </DialogHeader>
        <DialogFooter className={stacked ? styles.stacked : undefined}>
          {ordered.map(({ button, index }) => {
            const Part = button.style === 'cancel' ? AlertPrimitive.Cancel : AlertPrimitive.Action
            return (
              <Part key={`${index}-${button.text}`} asChild>
                <Button
                  fullWidth={stacked}
                  preset={presetFor(button, index, entry.buttons)}
                  onClick={event => {
                    // The store closes the alert; the primitive's own close would only repeat it.
                    event.preventDefault()
                    answer(button)
                  }}
                >
                  {button.text}
                </Button>
              </Part>
            )
          })}
        </DialogFooter>
      </AlertDialogContent>
    </AlertPrimitive.Root>
  )
}

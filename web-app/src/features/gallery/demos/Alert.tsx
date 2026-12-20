import { Button, notify } from '@mrmeg/web-ui'
import { Alert } from '@mrmeg/web-ui/kit/Alert'

import { Example } from '../Example'

function confirmDiscard(): void {
  Alert.show({
    title: 'Discard draft?',
    message: 'Your changes to this sample draft are not saved.',
    buttons: [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard draft', style: 'destructive', onPress: () => notify.success('Sample draft discarded') },
    ],
  })
}

function acknowledge(): void {
  Alert.show({
    title: 'Export ready',
    message: 'The sample export finished. Nothing was written to disk.',
    buttons: [{ text: 'Close' }],
  })
}

function threeChoices(): void {
  Alert.show({
    title: 'Save changes before closing?',
    message: 'The sample document has changes that are not saved.',
    buttons: [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Close without saving', style: 'destructive', onPress: () => notify.info('Closed without saving') },
      { text: 'Save and close', onPress: () => notify.success('Sample document saved') },
    ],
  })
}

function required(): void {
  Alert.show({
    title: 'Choose a sample plan',
    message: 'There is no cancel button, so Escape does nothing and a plan has to be picked.',
    buttons: [
      { text: 'Use the free plan', onPress: () => notify.info('Free plan chosen') },
      { text: 'Use the team plan', onPress: () => notify.info('Team plan chosen') },
    ],
  })
}

function messageOnly(): void {
  Alert.show({
    message: 'The sample link was copied.',
    buttons: [{ text: 'Close' }],
  })
}

function queued(): void {
  Alert.show({
    title: 'First of two',
    message: 'Answer this one and the next opens.',
    buttons: [{ text: 'Show the next' }],
  })
  Alert.show({
    title: 'Second of two',
    message: 'This waited for the first to be answered.',
    buttons: [{ text: 'Close' }],
  })
}

export default function AlertDemo() {
  return (
    <>
      <Example
        title="Confirm"
        description="Alert.show from any handler. The cancel button takes focus, and Escape presses it."
      >
        <Button preset="outline" onClick={confirmDiscard}>Discard draft</Button>
      </Example>
      <Example title="Acknowledge" description="One button. Escape presses it too.">
        <Button preset="outline" onClick={acknowledge}>Export sample data</Button>
      </Example>
      <Example
        title="Three choices"
        description="Three or more buttons stack, with cancel at the bottom. The last default button is the filled one."
      >
        <Button preset="outline" onClick={threeChoices}>Close document</Button>
      </Example>
      <Example
        title="A required choice"
        description="With several buttons and none of them a cancel, Escape and the backdrop do nothing."
      >
        <Button preset="outline" onClick={required}>Choose a plan</Button>
      </Example>
      <Example title="Message only" description="Without a title, the message is the alert's title.">
        <Button preset="outline" onClick={messageOnly}>Copy link</Button>
      </Example>
      <Example title="Queued" description="One alert at a time. A second waits until the first is answered.">
        <Button preset="outline" onClick={queued}>Show two alerts</Button>
      </Example>
    </>
  )
}

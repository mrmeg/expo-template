import { useState } from 'react'

import { Button, Text } from '@mrmeg/web-ui'
import { InputOTP } from '@mrmeg/web-ui/kit/InputOTP'

import { Example } from '../Example'

const SAMPLE_CODE = '123456'

/** Checks the code once every cell is filled. The sample code is 123456. */
function VerifyEmail() {
  const [code, setCode] = useState('')
  const [result, setResult] = useState<'idle' | 'accepted' | 'rejected'>('idle')
  return (
    <form
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--space-smd)' }}
      onSubmit={(event) => {
        event.preventDefault()
        setResult(code === SAMPLE_CODE ? 'accepted' : 'rejected')
      }}
    >
      <Text size="base" tone="dim">
        Enter the sample code 123456. Pasting it fills every cell.
      </Text>
      <InputOTP
        value={code}
        onValueChange={(next) => {
          setCode(next)
          setResult('idle')
        }}
        onComplete={next => setResult(next === SAMPLE_CODE ? 'accepted' : 'rejected')}
        errorText={result === 'rejected' ? 'That code does not match. Check it and try again.' : undefined}
      />
      {result === 'accepted' && (
        <Text size="sm" tone="success" role="status">
          Code accepted
        </Text>
      )}
      <Button type="submit" size="sm" disabled={code.length < 6}>Verify</Button>
    </form>
  )
}

export default function InputOTPDemo() {
  return (
    <>
      <Example title="Default" description="Six digits. Typing moves to the next cell; Backspace clears and moves back.">
        <InputOTP aria-label="Default code" />
      </Example>
      <Example title="Length" description="The length prop sets the number of cells.">
        <InputOTP aria-label="Four digit code" length={4} />
      </Example>
      <Example title="Letters and digits" description={'With inputMode="text" it takes letters too, for a backup code.'}>
        <InputOTP aria-label="Backup code" inputMode="text" length={8} />
      </Example>
      <Example title="Secure" description="Each character is drawn as a dot.">
        <InputOTP aria-label="PIN" length={4} secure defaultValue="12" />
      </Example>
      <Example title="Error and disabled">
        <InputOTP aria-label="Code with an error" defaultValue="481" errorText="Enter all 6 digits" />
        <InputOTP aria-label="Disabled code" defaultValue="4815" disabled />
      </Example>
      <Example title="Verifying an email" layout="column">
        <VerifyEmail />
      </Example>
    </>
  )
}

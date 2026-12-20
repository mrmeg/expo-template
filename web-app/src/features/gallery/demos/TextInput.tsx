import { useState } from 'react'

import { Button, IconButton, TextInput } from '@mrmeg/web-ui'

import { Example } from '../Example'

const FIELD = { width: 'min(100%, 320px)' }

/** Validates on blur, then on every change once the field has an error. */
function EmailField() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const check = (value: string) => setError(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? undefined : 'Enter a valid email address')
  return (
    <TextInput
      label="Email"
      type="email"
      autoComplete="email"
      placeholder="you@example.com"
      required
      value={email}
      errorText={error}
      helperText="We send the receipt here."
      onChange={(event) => {
        setEmail(event.target.value)
        if (error !== undefined) check(event.target.value)
      }}
      onBlur={() => check(email)}
    />
  )
}

function SearchField() {
  const [query, setQuery] = useState('')
  return (
    <TextInput
      aria-label="Search"
      type="search"
      leftIcon="search"
      placeholder="Search sample files"
      value={query}
      onChange={event => setQuery(event.target.value)}
      trailing={query === '' ? undefined : <IconButton icon="x" label="Clear search" size="sm" onClick={() => setQuery('')} />}
    />
  )
}

export default function TextInputDemo() {
  return (
    <>
      <Example title="Label and helper" layout="column">
        <div style={FIELD}>
          <TextInput label="Display name" placeholder="Sample name" helperText="Shown on your profile and in comments." />
        </div>
      </Example>
      <Example title="Sizes" description="32, 36 and 40px. On a touch screen every size is 44px with 16px text, so iOS does not zoom." layout="column">
        <div style={FIELD}><TextInput aria-label="Small" size="sm" placeholder="Small" /></div>
        <div style={FIELD}><TextInput aria-label="Medium" size="md" placeholder="Medium" /></div>
        <div style={FIELD}><TextInput aria-label="Large" size="lg" placeholder="Large" /></div>
      </Example>
      <Example title="Validation" description="Leave the field to check it. The error replaces the helper and marks the field invalid." layout="column">
        <div style={FIELD}><EmailField /></div>
      </Example>
      <Example title="Password" description="The secure prop adds the show and hide button." layout="column">
        <div style={FIELD}>
          <TextInput label="Password" secure autoComplete="new-password" helperText="At least 8 characters." />
        </div>
      </Example>
      <Example title="Icon and trailing content" layout="column">
        <div style={FIELD}><SearchField /></div>
        <div style={FIELD}>
          <TextInput
            label="Price"
            inputMode="decimal"
            placeholder="0.00"
            trailing={<span style={{ color: 'var(--c-muted-foreground)' }}>USD</span>}
          />
        </div>
      </Example>
      <Example title="Disabled and read only" layout="column">
        <div style={FIELD}><TextInput label="Workspace" defaultValue="Sample workspace" disabled /></div>
        <div style={FIELD}><TextInput label="Account id" defaultValue="sample-0001" readOnly /></div>
      </Example>
      <Example title="In a form" description="One field and its action. Enter submits." layout="column">
        <form
          style={{ ...FIELD, display: 'flex', alignItems: 'flex-end', gap: 'var(--space-sm)' }}
          onSubmit={event => event.preventDefault()}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <TextInput label="Invite by email" type="email" placeholder="teammate@example.com" />
          </div>
          <Button type="submit">Invite</Button>
        </form>
      </Example>
    </>
  )
}

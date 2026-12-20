import { useState } from 'react'

import { Button, notify, Text, TextInput } from '@mrmeg/web-ui'
import { AlertDialog, Dialog } from '@mrmeg/web-ui/kit/Dialog'

import { Example } from '../Example'

function EditProfile() {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button preset="outline">Edit profile</Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>Edit profile</Dialog.Title>
          <Dialog.Description>Sample fields. Nothing here is saved.</Dialog.Description>
        </Dialog.Header>
        <form
          id="edit-profile"
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
          onSubmit={event => {
            event.preventDefault()
            setOpen(false)
            notify.success('Sample profile updated')
          }}
        >
          <TextInput label="Display name" defaultValue="Sample user" autoComplete="off" />
          <TextInput label="Email" type="email" defaultValue="sample@example.com" autoComplete="off" />
        </form>
        <Dialog.Footer>
          <Dialog.Close asChild>
            <Button preset="ghost">Cancel</Button>
          </Dialog.Close>
          <Button type="submit" form="edit-profile">Save changes</Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )
}

function DeleteProject() {
  return (
    <AlertDialog>
      <AlertDialog.Trigger asChild>
        <Button preset="destructive">Delete project</Button>
      </AlertDialog.Trigger>
      <AlertDialog.Content>
        <AlertDialog.Header>
          <AlertDialog.Title>Delete project?</AlertDialog.Title>
          <AlertDialog.Description>The sample project and its files are removed. This cannot be undone.</AlertDialog.Description>
        </AlertDialog.Header>
        <AlertDialog.Footer>
          <AlertDialog.Cancel asChild>
            <Button preset="ghost">Cancel</Button>
          </AlertDialog.Cancel>
          <AlertDialog.Action asChild>
            <Button preset="destructive" onClick={() => notify.success('Sample project deleted')}>
              Delete project
            </Button>
          </AlertDialog.Action>
        </AlertDialog.Footer>
      </AlertDialog.Content>
    </AlertDialog>
  )
}

const SECTIONS = [
  ['What the sample plan covers', 'The sample plan covers one workspace, three projects and a shared file library. It exists to show a dialog with more text than fits.'],
  ['How billing works', 'There is no billing in this sample. A real plan would say when it renews, what it costs and how to cancel it.'],
  ['What happens to your files', 'In this sample, nothing. A real policy would say how long files are kept after a plan ends and how to export them first.'],
  ['Who can see a project', 'Sample projects are visible only to you. A real one would list the roles that can view, edit and share.'],
  ['How to leave', 'Close this dialog. A real policy would describe how to delete an account and what that removes.'],
] as const

function LongContent() {
  return (
    <Dialog>
      <Dialog.Trigger asChild>
        <Button preset="outline">Read sample terms</Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>Sample terms</Dialog.Title>
          <Dialog.Description>Placeholder text, not real terms.</Dialog.Description>
        </Dialog.Header>
        {SECTIONS.map(([heading, body]) => (
          <div key={heading} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
            <Text as="h3" semantic="label">{heading}</Text>
            <Text size="base" tone="dim">{body}</Text>
          </div>
        ))}
        <Dialog.Footer>
          <Dialog.Close asChild>
            <Button>Close terms</Button>
          </Dialog.Close>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )
}

function NoActions() {
  return (
    <Dialog>
      <Dialog.Trigger asChild>
        <Button preset="ghost">What is a workspace?</Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>Workspaces</Dialog.Title>
          <Dialog.Description>
            A workspace holds projects and the people who work on them. Press Escape or outside the card to close this.
          </Dialog.Description>
        </Dialog.Header>
      </Dialog.Content>
    </Dialog>
  )
}

export default function DialogDemo() {
  return (
    <>
      <Example
        title="Dialog"
        description="A form or a task that needs the page out of the way. Focus moves in, Escape or a press on the backdrop closes it, and focus goes back to the trigger."
      >
        <EditProfile />
      </Example>
      <Example
        title="Alert dialog"
        description="A decision. The backdrop does not close it and focus starts on Cancel. Name the action on its button."
      >
        <DeleteProject />
      </Example>
      <Example title="Long content" description="The card is capped at 85% of the window's height and scrolls inside.">
        <LongContent />
      </Example>
      <Example title="Without actions" description="Information only: Escape and the backdrop are the way out.">
        <NoActions />
      </Example>
    </>
  )
}

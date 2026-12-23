import { useState } from 'react'

import { Button, Icon, notify } from '@mrmeg/web-ui'
import { AlertDialog } from '@mrmeg/web-ui/kit/Dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@mrmeg/web-ui/kit/DropdownMenu'

import { Example } from '../Example'

function ProjectActions() {
  const [confirming, setConfirming] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button preset="outline" rightIcon="chevron-down">Project actions</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => notify.info('Rename is a sample action')}>
            <Icon name="pencil" size={16} />
            Rename
            <DropdownMenuShortcut>⌘R</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => notify.info('Duplicate is a sample action')}>
            <Icon name="copy" size={16} />
            Duplicate
            <DropdownMenuShortcut>⌘D</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => notify.info('Archive is a sample action')}>
            <Icon name="archive" size={16} />
            Archive
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            <Icon name="upload" size={16} />
            Publish
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
            <Icon name="trash" size={16} />
            Delete project
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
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
              <Button preset="destructive" onClick={() => notify.success('Sample project deleted')}>Delete project</Button>
            </AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog>
    </>
  )
}

function ViewOptions() {
  const [statusBar, setStatusBar] = useState(true)
  const [activity, setActivity] = useState(false)
  const [sort, setSort] = useState('modified')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button preset="outline" rightIcon="chevron-down">View</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>Show</DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuCheckboxItem checked={statusBar} onCheckedChange={setStatusBar}>Status bar</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={activity} onCheckedChange={setActivity}>Activity panel</DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Sort by</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
          <DropdownMenuRadioItem value="name">Name</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="modified">Date modified</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="size">Size</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ShareMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button preset="outline" rightIcon="chevron-down">Share</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={() => notify.success('Sample link copied')}>
          <Icon name="link-horizontal" size={16} />
          Copy link
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Icon name="send" size={16} />
            Send to
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem onSelect={() => notify.info('Email is a sample target')}>
              <Icon name="mail" size={16} />
              Email
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => notify.info('Messages is a sample target')}>
              <Icon name="message-circle" size={16} />
              Messages
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem inset onSelect={() => notify.info('Sharing settings are a sample')}>Sharing settings</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function DropdownMenuDemo() {
  return (
    <>
      <Example
        title="Actions"
        description="Icons, shortcuts, a disabled item and a destructive one. Delete asks first, in an alert dialog."
      >
        <ProjectActions />
      </Example>
      <Example
        title="Checkbox and radio items"
        description="Options that change the view. Labels name each group; the keyboard passes over them."
      >
        <ViewOptions />
      </Example>
      <Example
        title="Submenu"
        description="Opens on hover, the right arrow or Enter. An inset item lines up with the text of the others."
      >
        <ShareMenu />
      </Example>
    </>
  )
}

/**
 * The display name, as the Expo app's `EditProfileSheet` edits it: saved to
 * the shared profile store (`@/client/features/profile/profileStore`), which
 * keeps it on this device. A `Dialog`, for the reasons `ChangePasswordDialog`
 * gives.
 *
 * The draft is `null` until typed into, so the field shows the saved name and
 * closing drops what was typed, with no effect to reset it (the Expo sheet's
 * rule). Enter saves.
 */
import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useProfileStore } from '@/client/features/profile/profileStore'

import { Button, Dialog, notify, TextInput } from '@mrmeg/web-ui'

import styles from './ProfilePage.module.css'

export interface EditProfileDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Whether a sign-in provider is configured; decides the helper copy. */
  authEnabled: boolean
  /** What the header shows when the display name is empty. */
  fallbackName: string
}

export function EditProfileDialog({ open, onOpenChange, authEnabled, fallbackName }: EditProfileDialogProps) {
  const { t } = useTranslation()
  const formId = useId()
  const displayName = useProfileStore(s => s.displayName)
  const setDisplayName = useProfileStore(s => s.setDisplayName)
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? displayName

  const close = (next: boolean) => {
    if (!next) setDraft(null)
    onOpenChange(next)
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setDisplayName(value.trim())
    notify.success(t('web.profile.profileUpdated'))
    close(false)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <Dialog.Content data-testid="edit-profile-dialog">
        <Dialog.Header>
          <Dialog.Title>{t('web.profile.editProfile')}</Dialog.Title>
          <Dialog.Description>
            {authEnabled ? t('web.profile.displayNameHelp') : t('web.profile.displayNameHelpLocal')}
          </Dialog.Description>
        </Dialog.Header>
        <form id={formId} className={styles.dialogForm} onSubmit={save} noValidate>
          <TextInput
            label={t('web.profile.displayName')}
            value={value}
            onChange={event => setDraft(event.target.value)}
            placeholder={fallbackName}
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="done"
            data-testid="edit-profile-name"
          />
        </form>
        <Dialog.Footer>
          <Dialog.Close asChild>
            <Button preset="ghost">{t('web.profile.cancel')}</Button>
          </Dialog.Close>
          <Button type="submit" form={formId} data-testid="edit-profile-save">
            {t('common.save')}
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )
}

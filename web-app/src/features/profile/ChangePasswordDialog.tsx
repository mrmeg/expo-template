/**
 * Change password, hosted as the Expo app's `ChangePasswordSheet` hosts it:
 * opened from its row while the code is sent, then the reset form. Here it is
 * the kit's `Dialog` at every width, not a bottom sheet: a form with two
 * password fields and the keyboard up holds still in a centered card that
 * scrolls inside itself, there is no drag that closes it and drops what was
 * typed, and one host needs no guess at the screen's width.
 *
 * While the code is on its way the description says so; once it is sent the
 * first code cell takes focus. Escape, the backdrop and Cancel close it, and
 * focus goes back to the row (`useDialogReturnFocus` in the kit's dialog).
 */
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { ChangePasswordFlow } from '@/client/features/profile/hooks/useChangePassword'

import { ResetPasswordForm } from '~/features/auth/ResetPasswordForm'
import { Button, Dialog, Spinner } from '@mrmeg/web-ui'

import styles from './ProfilePage.module.css'

export function ChangePasswordDialog({ flow, email }: { flow: ChangePasswordFlow; email: string }) {
  const { t } = useTranslation()
  const titleId = useId()
  const sending = flow.phase === 'sending'

  return (
    <Dialog open={flow.open} onOpenChange={flow.setOpen}>
      <Dialog.Content data-testid="change-password-dialog">
        <Dialog.Header>
          {/* Radix keeps the title's own id (it checks for it); the span names the form inside. */}
          <Dialog.Title><span id={titleId}>{t('web.profile.changePassword')}</span></Dialog.Title>
          <Dialog.Description className={styles.dialogStatus} aria-live="polite">
            {sending
              ? (
                  <>
                    <Spinner size={16} />
                    {t('web.profile.sendingCode', { email })}
                  </>
                )
              : t('web.profile.newPasswordDescription', { email })}
          </Dialog.Description>
        </Dialog.Header>
        {sending
          ? (
              <Dialog.Footer>
                <Dialog.Close asChild>
                  <Button preset="ghost">{t('web.profile.cancel')}</Button>
                </Dialog.Close>
              </Dialog.Footer>
            )
          : (
              <ResetPasswordForm
                onSubmit={flow.submit}
                loading={flow.submitting}
                error={flow.error}
                embedded={{
                  labelledBy: titleId,
                  actions: (
                    <Dialog.Footer>
                      <Dialog.Close asChild>
                        <Button preset="ghost">{t('web.profile.cancel')}</Button>
                      </Dialog.Close>
                      <Button type="submit" loading={flow.submitting} data-testid="change-password-submit">
                        {t('web.profile.changePassword')}
                      </Button>
                    </Dialog.Footer>
                  ),
                }}
                data-testid="change-password-form"
              />
            )}
      </Dialog.Content>
    </Dialog>
  )
}

/**
 * Change password while signed in, through the provider's reset flow: a code
 * goes to the account's email, and the reset form collects it with the new
 * password. `ChangePasswordDialog` draws it.
 *
 * COPIED LOGIC, pending extraction. This is `useChangePassword` from the Expo
 * app's `client/features/profile/ChangePasswordSheet.tsx`, which shares a file
 * with the sheet that draws it (React Native and the kit's BottomSheet), so
 * the web build refuses the import. It holds no view: moved to its own file
 * under `client/features/profile/`, both apps can import one copy. The
 * provider calls are `useAuth`'s, unchanged; the toasts are this app's
 * `notify`, which takes the Expo kit's shape.
 */
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/client/features/auth/hooks/useAuth'
import { isAuthError } from '@/client/features/auth/provider'

import { notify } from '~/kit'

type Phase = 'sending' | 'code'

function describe(error: unknown, fallback: string): string {
  return isAuthError(error) && error.message ? error.message : fallback
}

export interface ChangePasswordFlow {
  open: boolean
  phase: Phase
  error: string | undefined
  submitting: boolean
  /** Send the reset code and open the dialog. A row's `onClick`. */
  start: () => Promise<void>
  submit: (params: { code: string; newPassword: string }) => Promise<void>
  setOpen: (open: boolean) => void
}

export function useChangePassword(email: string | undefined): ChangePasswordFlow {
  const { t } = useTranslation()
  const { forgotPassword, resetPassword } = useAuth()
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<Phase>('sending')
  const [error, setError] = useState<string | undefined>(undefined)
  const [submitting, setSubmitting] = useState(false)

  const start = useCallback(async () => {
    if (!email) return
    setOpen(true)
    setPhase('sending')
    setError(undefined)
    try {
      const result = await forgotPassword(email)
      if (result.status === 'codeSent') {
        setPhase('code')
        return
      }
      setOpen(false)
      notify.info(t('web.profile.checkEmailToFinish'))
    } catch (err) {
      setOpen(false)
      notify.error(describe(err, t('web.profile.resetCodeFailed')))
    }
  }, [email, forgotPassword, t])

  const submit = useCallback(
    async ({ code, newPassword }: { code: string; newPassword: string }) => {
      if (!email) return
      setSubmitting(true)
      setError(undefined)
      try {
        await resetPassword({ email, code, newPassword })
        notify.success(t('web.profile.passwordUpdated'))
        setOpen(false)
      } catch (err) {
        setError(describe(err, t('web.profile.passwordUpdateFailed')))
      } finally {
        setSubmitting(false)
      }
    },
    [email, resetPassword, t],
  )

  return { open, phase, error, submitting, start, submit, setOpen }
}

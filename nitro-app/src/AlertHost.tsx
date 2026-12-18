/**
 * Shows `Alert.alert` requests. NitroUI has no system alert, so the alert is
 * the kit's own dialog look drawn over the window, one at a time.
 */
import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { StyledText } from '@mrmeg/expo-ui/components/StyledText'
import { spacing } from '@mrmeg/expo-ui/constants'
import { useTheme } from '@mrmeg/expo-ui/hooks'
import { setAlertPresenter, type AlertButton, type AlertRequest } from '~/rn/Alert'
import { WindowPortal } from '~/rn/portal'

export function AlertHost() {
  const { theme } = useTheme()
  const [queue, setQueue] = useState<AlertRequest[]>([])

  useEffect(() => {
    setAlertPresenter(request => setQueue(current => [...current, request]))
    return () => setAlertPresenter(undefined)
  }, [])

  const request = queue[0]
  if (request === undefined) return null

  const close = (button?: AlertButton) => {
    setQueue(current => current.slice(1))
    if (button === undefined) request.onDismiss?.()
    else button.onPress?.()
  }
  const stacked = request.buttons.length > 2

  return (
    <WindowPortal>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={request.cancelable ? () => close() : undefined} />
        <View style={{ width: '100%', maxWidth: 320, borderRadius: 14, backgroundColor: theme.colors.card, overflow: 'hidden' }}>
          <View style={{ padding: spacing.lg, gap: spacing.xs }}>
            <StyledText fontWeight="semibold" size="lg" style={{ textAlign: 'center' }}>{request.title}</StyledText>
            {request.message === undefined || request.message === '' ? null : (
              <StyledText size="base" style={{ textAlign: 'center', color: theme.colors.mutedForeground }}>{request.message}</StyledText>
            )}
          </View>
          <View style={{ flexDirection: stacked ? 'column' : 'row', borderTopWidth: 1, borderTopColor: theme.colors.border }}>
            {request.buttons.map((button, index) => (
              <Pressable
                key={index}
                onPress={() => close(button)}
                style={{
                  flex: stacked ? undefined : 1,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: spacing.md,
                  borderLeftWidth: !stacked && index > 0 ? 1 : 0,
                  borderTopWidth: stacked && index > 0 ? 1 : 0,
                  borderLeftColor: theme.colors.border,
                  borderTopColor: theme.colors.border,
                }}
              >
                <StyledText
                  fontWeight={button.style === 'cancel' ? 'normal' : 'semibold'}
                  style={{ color: button.style === 'destructive' ? theme.colors.destructive : theme.colors.link }}
                >
                  {button.text ?? 'OK'}
                </StyledText>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </WindowPortal>
  )
}

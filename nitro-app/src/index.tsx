import { createElement } from 'react'
import { Application, renderRoot, ViewController, Window } from 'nitro-ui-renderer'
import { router } from 'expo-router'
import { useThemeStore } from '@mrmeg/expo-ui/state'
import { guardConsole, listenForDevCommands, onDevCommand } from '~/rn/debug'
import { installHostExtras } from '~/rn/host'
import { attachWindow } from '~/rn/window'
import { Alert } from '~/rn/Alert'
import { Appearance, Platform } from '~/rn/apis'
import { App } from './App'

installHostExtras()
guardConsole()

// Android: the kit keeps a Light or Dark choice to itself there, because in the Expo app React
// Navigation colours the bars from JavaScript. NitroUI's navigation bar and tab bar take their
// colours from the activity's day or night theme, so the choice goes to the activity (which
// Android recreates; the JavaScript runtime stays).
if (Platform.OS === 'android') {
  let applied: string | undefined
  const apply = (theme: 'light' | 'dark' | 'system') => {
    if (theme === applied) return
    applied = theme
    Appearance.setColorScheme(theme === 'system' ? null : theme)
  }
  useThemeStore.subscribe(state => apply(state.userTheme))
}

// Development only: open a screen or switch the theme from the build machine.
onDevCommand('push', href => router.push(href))
onDevCommand('replace', href => router.replace(href))
onDevCommand('back', () => router.back())
onDevCommand('top', () => router.dismissAll())
onDevCommand('theme', theme => useThemeStore.getState().setTheme(theme as 'light' | 'dark' | 'system'))
onDevCommand('alert', text => Alert.alert('Sample alert', text, [{ text: 'Cancel', style: 'cancel' }, { text: 'OK' }]))
listenForDevCommands()

// `registerApp` renders before it creates the window. This app creates the
// window first, so the first render already knows the screen's size and scale.
Application.registerRoot(scene => {
  const controller = new ViewController()
  controller.view.setBackgroundColor(0xffffffff)
  const window = new Window(scene, controller)
  attachWindow(controller, window.screen)
  renderRoot(createElement(App), controller)
  return window
})

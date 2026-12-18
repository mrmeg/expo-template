import { createElement } from 'react'
import { Application, renderRoot, ViewController, Window } from 'nitro-ui-renderer'
import { mirrorConsole } from '~/rn/debug'
import { installHostExtras } from '~/rn/host'
import { attachWindow } from '~/rn/window'
import { App } from './App'

installHostExtras()
mirrorConsole()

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

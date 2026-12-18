/**
 * The app's screens, from the same files Expo Router reads.
 *
 * `virtual:app-routes` lists every route file under the repository's `app/`.
 * This module sorts them the way the Expo app's layouts do: the four tab
 * screens, the stack screens named in `MAIN_STACK_SCREENS`, and the rest
 * (`billing/return`, `+not-found`), which the root stack shows without a header.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import files from 'virtual:app-routes'
import { configureRoutes } from 'expo-router'
import { MAIN_STACK_SCREENS } from '@/client/features/navigation/mainStackScreens'
import { NAV_DESTINATIONS } from '@/client/features/navigation/navDestinations'

export const TABS_SCREEN = '(tabs)'
export const NOT_FOUND_SCREEN = '+not-found'

type Screen = LazyExoticComponent<ComponentType>

export interface StackRoute {
  name: string
  component: Screen
  /** The entry in `MAIN_STACK_SCREENS`, when the Expo app's main stack lists this screen. */
  options: (typeof MAIN_STACK_SCREENS)[number]['options'] | undefined
}

export interface TabRoute {
  name: string
  label: string
  icon: string
  component: Screen
}

const screens = new Map<string, Screen>()
for (const file of files) {
  // `(main)` is the group both stacks of the Expo app share; here there is one stack.
  const name = file.name.startsWith('(main)/') ? file.name.slice('(main)/'.length) : file.name
  screens.set(name, lazy(file.load))
}

export const tabRoutes: TabRoute[] = NAV_DESTINATIONS.flatMap(destination => {
  const component = screens.get(`${TABS_SCREEN}/${destination.name}`)
  return component === undefined ? [] : [{ name: destination.name, label: destination.label, icon: destination.icon, component: component }]
})

const listed = new Map<string, (typeof MAIN_STACK_SCREENS)[number]['options']>(MAIN_STACK_SCREENS.map(screen => [screen.name, screen.options]))

export const stackRoutes: StackRoute[] = [...screens.entries()]
  .filter(([name]) => !name.startsWith(`${TABS_SCREEN}/`))
  .map(([name, component]) => ({ name: name, component: component, options: listed.get(name) }))

export const tabsOptions = listed.get(TABS_SCREEN)

configureRoutes([
  ...tabRoutes.map(tab => ({ name: tab.name, tabOf: TABS_SCREEN })),
  ...stackRoutes.map(route => ({ name: route.name })),
])

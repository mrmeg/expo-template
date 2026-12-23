/**
 * `DEFAULT_TEMPLATE_PATCHES` against the kit's source as it is. The bundler stops at a patch that no
 * longer applies, but only when an app is bundled; this finds it when the kit changes.
 */
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DEFAULT_TEMPLATE_PATCHES } from '../src/bundler/index'

const REPO = resolve(import.meta.dir, '../../../..')
const COMPONENTS = 'packages/ui/src/components'

/** A kit file with its patches applied in order, as the bundler applies them. */
function patched(file: string): string {
  return DEFAULT_TEMPLATE_PATCHES.filter(patch => patch.file === file).reduce(
    (source, patch) => source.replace(patch.find, patch.replace),
    readFileSync(resolve(REPO, file), 'utf8'),
  )
}

describe('every default patch', () => {
  for (const { file, find } of DEFAULT_TEMPLATE_PATCHES) {
    test(`finds its text once in ${file}: ${find.split('\n')[0]}`, () => {
      expect(file.startsWith('packages/ui/src/')).toBe(true)
      expect(existsSync(resolve(REPO, file))).toBe(true)
      expect(readFileSync(resolve(REPO, file), 'utf8').split(find).length - 1).toBe(1)
    })
  }
})

describe("the kit's overlays pad with the window's insets", () => {
  for (const name of ['Dialog', 'MediaViewer', 'BottomSheet', 'Notification']) {
    test(name, () => {
      const source = patched(`${COMPONENTS}/${name}.tsx`)
      expect(source).toContain('import { useOverlayInsets as useWindowInsets } from "~/rn/portal";')
      expect(source).not.toContain('from "../hooks/useWindowInsets"')
    })
  }

  for (const name of ['Select', 'Popover', 'DropdownMenu']) {
    test(name, () => {
      const source = patched(`${COMPONENTS}/${name}.tsx`)
      expect(source).toContain('import { useOverlayInsets as useSafeAreaInsets } from "~/rn/portal";')
      expect(source).not.toContain('from "react-native-safe-area-context"')
    })
  }

  test('Drawer as an overlay; its rail is part of the page and keeps the insets set for the page', () => {
    const source = patched(`${COMPONENTS}/Drawer.tsx`)
    const overlay = source.indexOf('function DrawerOverlayContent(')
    const rail = source.indexOf('function DrawerRailContent(')
    expect(overlay).toBeGreaterThan(-1)
    expect(rail).toBeGreaterThan(overlay)
    expect(source).toContain('import { useOverlayInsets } from "~/rn/portal";')
    expect(source).toContain('import { useSafeAreaInsets } from "react-native-safe-area-context";')
    expect(source.slice(overlay, rail)).toContain('const insets = useOverlayInsets();')
    expect(source.slice(overlay, rail)).not.toContain('useSafeAreaInsets()')
    expect(source.slice(rail)).toContain('const insets = useSafeAreaInsets();')
    expect(source.slice(rail)).not.toContain('useOverlayInsets()')
  })
})

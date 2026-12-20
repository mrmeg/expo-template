/**
 * Builds the Expo template's own source for NitroUI via `@mrmeg/nitro-compat`.
 */
import {
  createNitroCompatPlugin,
  DEFAULT_PLAIN_FILES,
  DEFAULT_TEMPLATE_PATCHES,
} from '@mrmeg/nitro-compat/bundler'

export default createNitroCompatPlugin({
  repoRoot: '..',
  scheme: 'templatenitro',
  workspacePackages: ['ui', 'ops', 'media', 'purchases', 'analytics'],
  plainFiles: DEFAULT_PLAIN_FILES,
  patches: DEFAULT_TEMPLATE_PATCHES,
})

/**
 * The rule the web app is built on: shared logic resolves, a view dependency
 * fails the build and names who imported it.
 */
import { describe, expect, test } from 'bun:test'
import { join, resolve } from 'node:path'

import { createWebTemplatePlugin, PLATFORM_DIR, template } from '@mrmeg/web-ui/vite'

const app = resolve(import.meta.dir, '..')
const repo = resolve(app, '..')
const plugin = createWebTemplatePlugin({ root: app, repoRoot: repo, mode: 'test' })

function resolveId(request: string, importer: string, instance = plugin): string | null {
  const context = {
    error(message: string): never {
      throw new Error(message)
    },
  }
  const hook = instance.resolveId as unknown as (this: typeof context, request: string, importer: string) => string | null
  return hook.call(context, request, importer)
}

const appFile = join(app, 'src/features/tasks/TasksPage.tsx')
const pkgFile = join(app, 'packages/web-ui/src/kit/Image.tsx')
const repoFile = join(repo, 'client/features/profile/profileStore.ts')

describe('what resolves', () => {
  test('~/ is this app, @/ is the repository', () => {
    expect(resolveId('~/app/destinations', appFile)).toBe(join(app, 'src/app/destinations.ts'))
    expect(resolveId('@/core/tasks/operations', appFile)).toBe(join(repo, 'core/tasks/operations.ts'))
  })

  test('a query rides along', () => {
    expect(resolveId('~/app/Shell.module.css?url', appFile)).toBe(`${join(app, 'src/app/Shell.module.css')}?url`)
  })

  test('a configured workspace package is its source, while @mrmeg/web-ui is left to Vite', () => {
    expect(resolveId('@mrmeg/expo-media/client', appFile)).toBe(join(repo, 'packages/media/src/client/index.ts'))
    expect(resolveId('@mrmeg/web-ui', appFile)).toBeNull()
    expect(resolveId('@mrmeg/web-ui/tokens', appFile)).toBeNull()
  })

  test('the platform modules shared logic reads are the stand-ins', () => {
    expect(resolveId('react-native', repoFile)).toBe(join(PLATFORM_DIR, 'react-native.ts'))
    expect(resolveId('@react-native-async-storage/async-storage', repoFile)).toBe(join(PLATFORM_DIR, 'async-storage.ts'))
    expect(resolveId('expo-constants', repoFile)).toBe(join(PLATFORM_DIR, 'expo-constants.ts'))
    expect(resolveId('react-native', pkgFile)).toBe(join(PLATFORM_DIR, 'react-native.ts'))
  })

  test('a repository file never resolves to its .native sibling', () => {
    const importer = join(repo, 'packages/media/src/client/index.ts')
    expect(resolveId('./nativeFile', importer)).toBe(join(repo, 'packages/media/src/client/nativeFile.ts'))
  })

  test('the Clerk client resolves to the browser implementation in test/dev and when Clerk is selected in production', () => {
    expect(resolveId('@/client/features/auth/provider/clerkClient', appFile)).toBe(join(PLATFORM_DIR, 'clerk-client.ts'))

    const prodClerk = createWebTemplatePlugin({
      root: app,
      repoRoot: repo,
      mode: 'production',
      publicEnv: { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_123' },
    })
    expect(resolveId('@/client/features/auth/provider/clerkClient', appFile, prodClerk)).toBe(
      join(PLATFORM_DIR, 'clerk-client.ts'),
    )
  })

  test('the Clerk client resolves to the zero-SDK stub in auth-off and Cognito-only production builds', () => {
    const resolveWith = (publicEnv: Record<string, string>) => {
      const p = template({ root: app, mode: 'production', publicEnv })
      return resolveId('@/client/features/auth/provider/clerkClient', appFile, p)
    }
    expect(resolveWith({})).toBe(join(PLATFORM_DIR, 'clerk-client-stub.ts'))
    expect(resolveWith({
      EXPO_PUBLIC_USER_POOL_ID: 'us-east-1_abc',
      EXPO_PUBLIC_USER_POOL_CLIENT_ID: 'client_123',
    })).toBe(join(PLATFORM_DIR, 'clerk-client-stub.ts'))
    expect(resolveWith({
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_123',
      EXPO_PUBLIC_USER_POOL_ID: 'us-east-1_abc',
      EXPO_PUBLIC_USER_POOL_CLIENT_ID: 'client_123',
    })).toBe(join(PLATFORM_DIR, 'clerk-client-stub.ts'))
  })

  test('custom workspacePackages skips non-existent folders gracefully', () => {
    const custom = createWebTemplatePlugin({
      root: app,
      repoRoot: repo,
      mode: 'test',
      workspacePackages: ['ops', 'does-not-exist'],
    })
    expect(resolveId('@mrmeg/ops/client', appFile, custom)).toBe(join(repo, 'packages/ops/src/client/index.ts'))
    // Media was not listed, so Vite handles it instead of throwing.
    expect(resolveId('@mrmeg/expo-media/client', appFile, custom)).toBeNull()
  })
})

describe('what does not', () => {
  test.each(['expo-image', 'react-native-reanimated', 'expo-router', '@expo/ui/community/bottom-sheet', '@rn-primitives/slot'])(
    '%s fails the build and names the importer',
    (module) => {
      expect(() => resolveId(module, repoFile)).toThrow(/React Native or Expo module, imported by client\/features\/profile\/profileStore\.ts/)
    },
  )

  test('a view dependency fails from this app\'s own files too', () => {
    expect(() => resolveId('expo-image', appFile)).toThrow(/imported by web-app\/src\/features\/tasks\/TasksPage\.tsx/)
  })

  test('a path that names no file says so', () => {
    expect(() => resolveId('~/nope/missing', appFile)).toThrow(/names no file in the web app/)
    expect(() => resolveId('@/nope/missing', appFile)).toThrow(/names no repository file/)
  })

  test('an installed package is left to Vite', () => {
    expect(resolveId('react', appFile)).toBeNull()
    expect(resolveId('zod', repoFile)).toBeNull()
  })
})

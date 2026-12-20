/**
 * The rule the web app is built on: shared logic resolves, a view dependency
 * fails the build and names who imported it.
 */
import { describe, expect, test } from 'bun:test'
import { join, resolve } from 'node:path'

import { template } from '../vite/template'

const app = resolve(import.meta.dir, '..')
const repo = resolve(app, '..')
const plugin = template({ root: app, mode: 'test' })

function resolveId(request: string, importer: string): string | null {
  const context = {
    error(message: string): never {
      throw new Error(message)
    },
  }
  const hook = plugin.resolveId as unknown as (this: typeof context, request: string, importer: string) => string | null
  return hook.call(context, request, importer)
}

const appFile = join(app, 'src/features/tasks/TasksPage.tsx')
const repoFile = join(repo, 'client/features/profile/profileStore.ts')

describe('what resolves', () => {
  test('~/ is this app, @/ is the repository', () => {
    expect(resolveId('~/app/hints', appFile)).toBe(join(app, 'src/app/hints.ts'))
    expect(resolveId('@/core/tasks/operations', appFile)).toBe(join(repo, 'core/tasks/operations.ts'))
  })

  test('a query rides along', () => {
    expect(resolveId('~/styles/global.css?url', appFile)).toBe(`${join(app, 'src/styles/global.css')}?url`)
  })

  test('a workspace package is its source', () => {
    expect(resolveId('@mrmeg/expo-media/client', appFile)).toBe(join(repo, 'packages/media/src/client/index.ts'))
  })

  test('the platform modules shared logic reads are the stand-ins', () => {
    expect(resolveId('react-native', repoFile)).toBe(join(app, 'src/platform/react-native.ts'))
    expect(resolveId('@react-native-async-storage/async-storage', repoFile)).toBe(join(app, 'src/platform/async-storage.ts'))
    expect(resolveId('expo-constants', repoFile)).toBe(join(app, 'src/platform/expo-constants.ts'))
  })

  test('a repository file never resolves to its .native sibling', () => {
    const importer = join(repo, 'packages/media/src/client/index.ts')
    expect(resolveId('./nativeFile', importer)).toBe(join(repo, 'packages/media/src/client/nativeFile.ts'))
  })

  test('the Clerk client resolves to the browser implementation in test/dev and when Clerk is selected in production', () => {
    expect(resolveId('@/client/features/auth/provider/clerkClient', appFile)).toBe(join(app, 'src/platform/clerk-client.ts'))

    const prodClerk = template({
      root: app,
      mode: 'production',
      publicEnv: { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_123' },
    })
    const resolveWith = (p: typeof prodClerk, req: string) => {
      const ctx = { error(msg: string): never { throw new Error(msg) } }
      return (p.resolveId as unknown as (this: typeof ctx, r: string, i: string) => string | null).call(ctx, req, appFile)
    }
    expect(resolveWith(prodClerk, '@/client/features/auth/provider/clerkClient')).toBe(join(app, 'src/platform/clerk-client.ts'))
  })

  test('the Clerk client resolves to the zero-SDK stub in auth-off and Cognito-only production builds', () => {
    const resolveWith = (publicEnv: Record<string, string>) => {
      const p = template({ root: app, mode: 'production', publicEnv })
      const ctx = { error(msg: string): never { throw new Error(msg) } }
      return (p.resolveId as unknown as (this: typeof ctx, r: string, i: string) => string | null).call(
        ctx,
        '@/client/features/auth/provider/clerkClient',
        appFile,
      )
    }
    expect(resolveWith({})).toBe(join(app, 'src/platform/clerk-client-stub.ts'))
    expect(resolveWith({
      EXPO_PUBLIC_USER_POOL_ID: 'us-east-1_abc',
      EXPO_PUBLIC_USER_POOL_CLIENT_ID: 'client_123',
    })).toBe(join(app, 'src/platform/clerk-client-stub.ts'))
    expect(resolveWith({
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_123',
      EXPO_PUBLIC_USER_POOL_ID: 'us-east-1_abc',
      EXPO_PUBLIC_USER_POOL_CLIENT_ID: 'client_123',
    })).toBe(join(app, 'src/platform/clerk-client-stub.ts'))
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

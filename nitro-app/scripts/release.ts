/**
 * Unified NitroUI release helper CLI.
 *
 * Usage:
 *   bun scripts/release.ts ios-archive [options]
 *   bun scripts/release.ts android-aab [options]
 *   bun scripts/release.ts android-apk [options]
 *   bun scripts/release.ts ota-bundle [options]
 *
 * Add `--dry-run` to any command to inspect the exact underlying tool invocations
 * without running native builds.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_OUT_ROOT = join(APP_ROOT, 'dist-release')

interface ParsedArgs {
  command: string | undefined
  flags: Map<string, string | boolean>
}

function parseArgs(argv: string[]): ParsedArgs {
  const command = argv[0] && !argv[0].startsWith('-') ? argv[0] : undefined
  const flags = new Map<string, string | boolean>()
  const start = command === undefined ? 0 : 1
  for (let i = start; i < argv.length; i++) {
    const token = argv[i]!
    if (!token.startsWith('-')) continue
    if (token.startsWith('--') && token.includes('=')) {
      const eq = token.indexOf('=')
      flags.set(token.slice(2, eq), token.slice(eq + 1))
      continue
    }
    const key = token.replace(/^--?/, '')
    const next = argv[i + 1]
    if (next !== undefined && !next.startsWith('-')) {
      flags.set(key, next)
      i++
    } else {
      flags.set(key, true)
    }
  }
  return { command, flags }
}

function stringFlag(flags: Map<string, string | boolean>, name: string): string | undefined {
  const val = flags.get(name)
  return typeof val === 'string' && val.trim() !== '' ? val.trim() : undefined
}

function boolFlag(flags: Map<string, string | boolean>, name: string): boolean {
  const val = flags.get(name)
  return val === true || val === 'true' || val === '1'
}

function runCommand(
  cmd: string,
  args: string[],
  options: { cwd?: string; env?: Record<string, string | undefined>; dryRun?: boolean } = {},
): void {
  const cwd = options.cwd ?? APP_ROOT
  const rendered = [cmd, ...args.map(arg => (/\s/.test(arg) ? JSON.stringify(arg) : arg))].join(' ')
  console.log(`[release] (${relative(APP_ROOT, cwd) || '.'}) $ ${rendered}`)
  if (options.dryRun) return

  const result = spawnSync(cmd, args, {
    cwd,
    env: options.env ? { ...process.env, ...options.env } : process.env,
    stdio: 'inherit',
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

function findFilesByName(rootDir: string, filename: string, maxDepth = 6): string[] {
  const found: string[] = []
  if (!existsSync(rootDir)) return found
  function walk(dir: string, depth: number) {
    if (depth > maxDepth) return
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isFile() && entry.name === filename) found.push(full)
      else if (entry.isDirectory()) walk(full, depth + 1)
    }
  }
  walk(rootDir, 0)
  return found
}

function readAppVersion(): { version: string; buildNumber: string } {
  const pkg = JSON.parse(readFileSync(join(APP_ROOT, 'package.json'), 'utf8')) as { version?: string }
  let version = pkg.version ?? '1.0.0'
  let buildNumber = '1'
  const pbx = join(APP_ROOT, 'ios', 'NitroUI.xcodeproj', 'project.pbxproj')
  if (existsSync(pbx)) {
    const content = readFileSync(pbx, 'utf8')
    const marketing = /MARKETING_VERSION\s*=\s*([^;]+);/.exec(content)
    const build = /CURRENT_PROJECT_VERSION\s*=\s*([^;]+);/.exec(content)
    if (marketing?.[1]) version = marketing[1].trim()
    if (build?.[1]) buildNumber = build[1].trim()
  }
  return { version, buildNumber }
}

function printHelp(): void {
  console.log(`NitroUI release CLI

Usage:
  bun scripts/release.ts <command> [options]

Commands:
  ios-archive   Build an iOS Release .xcarchive (and optional .ipa export via --export-options)
  android-aab   Build a signed Android App Bundle (.aab) for Google Play Console
  android-apk   Build a signed Android Release APK (.apk) for direct distribution/smoke testing
  ota-bundle    Build Release Hermes bytecode + manifest for nitro-updates OTA publishing

Common options:
  --dry-run               Print commands without executing them
  --skip-prepare          Skip running 'bun run nitro-ui prepare' before native builds
  --output <dir>          Output directory (default: dist-release/<target>)
  -h, --help              Show this help

ios-archive options:
  --scheme <name>         Xcode scheme (default: NitroUI)
  --team <id>             Apple DEVELOPMENT_TEAM (or set APPLE_DEVELOPMENT_TEAM)
  --archive-path <path>   Explicit .xcarchive path
  --derived-data <path>   Xcode derived data path (default: dist-release/ios/DerivedData)
  --export-options <path> ExportOptions.plist path to run 'xcodebuild -exportArchive'
  --allow-provisioning    Pass -allowProvisioningUpdates to xcodebuild

android-aab / android-apk options:
  --allow-debug-signing   Pass -PnitroAllowDebugSigning=true (local smoke testing only)

ota-bundle options:
  --platform <p>          ios, android, or all (default: all)
  --runtime-version <v>   Runtime compatibility version in manifest.json (default: app version)
`)
}

function cmdIosArchive(flags: Map<string, string | boolean>): void {
  const dryRun = boolFlag(flags, 'dry-run')
  const skipPrepare = boolFlag(flags, 'skip-prepare')
  const scheme = stringFlag(flags, 'scheme') ?? 'NitroUI'
  const outDir = resolve(APP_ROOT, stringFlag(flags, 'output') ?? join(DEFAULT_OUT_ROOT, 'ios'))
  const archivePath = resolve(APP_ROOT, stringFlag(flags, 'archive-path') ?? join(outDir, `${scheme}.xcarchive`))
  const derivedData = resolve(APP_ROOT, stringFlag(flags, 'derived-data') ?? join(outDir, 'DerivedData'))
  const exportOptions = stringFlag(flags, 'export-options')
  const team = stringFlag(flags, 'team') ?? process.env.APPLE_DEVELOPMENT_TEAM?.trim()
  const allowProvisioning = boolFlag(flags, 'allow-provisioning')

  if (!dryRun) mkdirSync(outDir, { recursive: true })
  if (!skipPrepare) {
    runCommand('bun', ['run', 'nitro-ui', 'prepare'], { dryRun })
  }

  const archiveArgs = [
    '-project',
    join(APP_ROOT, 'ios', 'NitroUI.xcodeproj'),
    '-scheme',
    scheme,
    '-configuration',
    'Release',
    '-destination',
    'generic/platform=iOS',
    '-derivedDataPath',
    derivedData,
    '-archivePath',
    archivePath,
  ]
  if (allowProvisioning) archiveArgs.push('-allowProvisioningUpdates')
  if (team) archiveArgs.push(`DEVELOPMENT_TEAM=${team}`)
  archiveArgs.push('archive')

  runCommand('xcodebuild', archiveArgs, { dryRun })

  if (exportOptions) {
    const exportPath = join(outDir, 'export')
    const exportArgs = [
      '-exportArchive',
      '-archivePath',
      archivePath,
      '-exportPath',
      exportPath,
      '-exportOptionsPlist',
      resolve(APP_ROOT, exportOptions),
    ]
    if (allowProvisioning) exportArgs.push('-allowProvisioningUpdates')
    runCommand('xcodebuild', exportArgs, { dryRun })
  }

  const maps = dryRun ? [join(derivedData, 'Build/Intermediates.noindex/ArchiveIntermediates/.../main.hbc.map')] : findFilesByName(derivedData, 'main.hbc.map', 10)
  console.log('\n[release] iOS archive summary:')
  console.log(`  Archive:    ${archivePath}`)
  console.log(`  dSYMs:      ${join(archivePath, 'dSYMs')}`)
  console.log(`  Source map: ${maps[0] ?? '(not found under derived data)'}`)
  if (exportOptions) console.log(`  IPA dir:    ${join(outDir, 'export')}`)
}

function cmdAndroid(task: 'bundleRelease' | 'assembleRelease', flags: Map<string, string | boolean>): void {
  const dryRun = boolFlag(flags, 'dry-run')
  const skipPrepare = boolFlag(flags, 'skip-prepare')
  const allowDebugSigning = boolFlag(flags, 'allow-debug-signing')
  const androidDir = join(APP_ROOT, 'android')
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew'

  if (!skipPrepare) {
    runCommand('bun', ['run', 'nitro-ui', 'prepare'], { dryRun })
  }

  const gradleArgs = [`:app:${task}`]
  if (allowDebugSigning) gradleArgs.push('-PnitroAllowDebugSigning=true')

  runCommand(gradlew, gradleArgs, { cwd: androidDir, dryRun })

  const artifact =
    task === 'bundleRelease'
      ? join(androidDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')
      : join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
  const sourcemap = join(
    APP_ROOT,
    '.nitro',
    'android',
    'runtime-build',
    'generated',
    'nitroUI',
    'sourcemaps',
    'release',
    'main.hbc.map',
  )
  const mapping = join(androidDir, 'app', 'build', 'outputs', 'mapping', 'release', 'mapping.txt')

  console.log(`\n[release] Android ${task} summary:`)
  console.log(`  Artifact:         ${artifact}`)
  console.log(`  Hermes sourcemap: ${sourcemap}`)
  console.log(`  R8 mapping:       ${mapping}`)
}

function buildOtaForPlatform(
  platform: 'ios' | 'android',
  baseOutDir: string,
  runtimeVersion: string,
  dryRun: boolean,
): void {
  const platformDir = join(baseOutDir, platform)
  const bundleDir = join(platformDir, 'payload')
  const symbolsDir = join(platformDir, 'symbols')
  const bundlePath = join(bundleDir, 'main.hbc')

  if (!dryRun) {
    mkdirSync(bundleDir, { recursive: true })
    mkdirSync(symbolsDir, { recursive: true })
  }

  const args = ['run', 'nitro-ui', 'bundle', '--release', '--platform', platform, '--output', bundlePath]
  let sourcemapPath: string | undefined

  if (platform === 'android') {
    const assetsDir = join(bundleDir, 'assets')
    const frameworkC = join(symbolsDir, 'NitroUIFramework.c')
    sourcemapPath = join(symbolsDir, 'main.hbc.map')
    args.push(
      '--android-assets-dir',
      assetsDir,
      '--static-framework-output',
      frameworkC,
      '--sourcemap-output',
      sourcemapPath,
    )
  } else {
    const assetCatalog = join(bundleDir, 'NitroUIImages.xcassets')
    args.push('--asset-catalog', assetCatalog)
  }

  runCommand('bun', args, { dryRun })

  let sha256 = '<computed-on-build>'
  let sizeBytes = 0
  if (!dryRun && existsSync(bundlePath)) {
    const bytes = readFileSync(bundlePath)
    sha256 = createHash('sha256').update(bytes).digest('hex')
    sizeBytes = statSync(bundlePath).size
  }

  const manifest = {
    schemaVersion: 1,
    platform,
    runtimeVersion,
    bundleFile: 'payload/main.hbc',
    sha256,
    sizeBytes,
    createdAt: new Date().toISOString(),
  }

  const manifestPath = join(platformDir, 'manifest.json')
  if (!dryRun) {
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  }

  console.log(`\n[release] OTA bundle summary (${platform}):`)
  console.log(`  Payload dir: ${bundleDir}`)
  console.log(`  Bundle:      ${bundlePath} (${sizeBytes} bytes)`)
  console.log(`  SHA-256:     ${sha256}`)
  console.log(`  Manifest:    ${manifestPath}`)
  if (sourcemapPath) {
    console.log(`  Source map:  ${sourcemapPath} (upload to Sentry; do not publish publicly)`)
  }
}

function cmdOtaBundle(flags: Map<string, string | boolean>): void {
  const dryRun = boolFlag(flags, 'dry-run')
  const rawPlatform = stringFlag(flags, 'platform') ?? 'all'
  if (rawPlatform !== 'ios' && rawPlatform !== 'android' && rawPlatform !== 'all') {
    console.error(`Invalid --platform "${rawPlatform}". Expected ios, android, or all.`)
    process.exit(1)
  }
  const outDir = resolve(APP_ROOT, stringFlag(flags, 'output') ?? join(DEFAULT_OUT_ROOT, 'ota'))
  const { version } = readAppVersion()
  const runtimeVersion = stringFlag(flags, 'runtime-version') ?? version

  const targets: ('ios' | 'android')[] = rawPlatform === 'all' ? ['ios', 'android'] : [rawPlatform]
  for (const target of targets) {
    buildOtaForPlatform(target, outDir, runtimeVersion, dryRun)
  }
}

function main(): void {
  const { command, flags } = parseArgs(process.argv.slice(2))
  if (command === undefined || boolFlag(flags, 'help') || boolFlag(flags, 'h')) {
    printHelp()
    process.exit(command === undefined ? 1 : 0)
  }

  switch (command) {
    case 'ios-archive':
      cmdIosArchive(flags)
      break
    case 'android-aab':
      cmdAndroid('bundleRelease', flags)
      break
    case 'android-apk':
      cmdAndroid('assembleRelease', flags)
      break
    case 'ota-bundle':
      cmdOtaBundle(flags)
      break
    default:
      console.error(`Unknown release command: "${command}"\n`)
      printHelp()
      process.exit(1)
  }
}

main()

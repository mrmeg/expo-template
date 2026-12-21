#!/usr/bin/env bun
/**
 * `nitro-updates` CLI: keygen, bundle, sign, and verify self-hostable OTA update directories.
 *
 * Output directory layout (ready to upload to R2, S3, or any static HTTP host):
 *   <out>/
 *     manifest.json
 *     manifest.sig       (when --private-key is supplied)
 *     main.hbc
 *     assets/
 *       <nitro_image_...>
 *       <nitro_font_...>
 */
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { chmod, copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  checkManifestCompatibility,
  extractRawEd25519PublicKeyBase64,
  generateEd25519KeyPair,
  parseManifestJson,
  sha256FileHex,
  signBytesEd25519,
  verifyEd25519Signature,
  verifyFileSha256,
  type GeneratedKeyPair,
  type UpdateAssetKind,
  type UpdateAssetManifest,
  type UpdateManifest,
  type UpdatePlatform,
} from './manifest'

export interface KeygenOptions {
  outDir?: string
  json?: boolean
}

export interface KeygenResult extends GeneratedKeyPair {
  outDir?: string
}

export interface SignOptions {
  manifestPath: string
  privateKey: string
  outPath?: string
}

export interface SignResult {
  manifestPath: string
  signaturePath: string
  signature: string
}

export interface VerifyOptions {
  dir: string
  publicKey?: string
  signature?: string
  runtimeVersion?: string
  channel?: string
  frameworkId?: string
}

export interface VerifyResult {
  ok: boolean
  manifest: UpdateManifest
  signatureVerified: boolean
  checkedAssets: number
}

export interface BundleCliOptions {
  entry: string
  platform: UpdatePlatform
  runtimeVersion: string
  outDir: string
  channel?: string
  id?: string
  baseUrl?: string
  privateKey?: string
  staticFramework?: boolean
  frameworkId?: string
  reactCompiler?: boolean
  appRoot?: string
}

export interface BundleCliResult {
  outDir: string
  manifestPath: string
  signaturePath?: string
  bundlePath: string
  manifest: UpdateManifest
  signature?: string
}

const FRAMEWORK_ID_RE = /__nitroUIFramework\s*=\s*\{\s*id:\s*"([0-9a-f]{64})"/i

/** Generates an Ed25519 signing key pair and optionally writes `private.pem`, `public.pem`, `public.base64`. */
export async function runKeygen(options: KeygenOptions = {}): Promise<KeygenResult> {
  const pair = generateEd25519KeyPair()
  if (options.outDir !== undefined) {
    const outDir = resolve(options.outDir)
    await mkdir(outDir, { recursive: true })
    const privatePath = join(outDir, 'private.pem')
    const publicPath = join(outDir, 'public.pem')
    const publicBase64Path = join(outDir, 'public.base64')
    await writeFile(privatePath, pair.privateKeyPem, { encoding: 'utf8', mode: 0o600 })
    await chmod(privatePath, 0o600)
    await writeFile(publicPath, pair.publicKeyPem, 'utf8')
    await writeFile(publicBase64Path, `${pair.publicKeyBase64}\n`, 'utf8')
    return { ...pair, outDir }
  }
  return pair
}

async function resolveKeyInput(valueOrPath: string): Promise<string> {
  const trimmed = valueOrPath.trim()
  if (trimmed.includes('BEGIN ') || !existsSync(trimmed)) {
    return trimmed
  }
  return readFile(trimmed, 'utf8')
}

/** Signs the exact UTF-8 bytes of a `manifest.json` file with Ed25519 and writes `manifest.sig`. */
export async function runSign(options: SignOptions): Promise<SignResult> {
  const manifestPath = resolve(options.manifestPath)
  const manifestBytes = await readFile(manifestPath)
  // Validate before signing so we never sign a broken manifest.
  parseManifestJson(manifestBytes.toString('utf8'))

  const privateKeyMaterial = await resolveKeyInput(options.privateKey)
  const signature = signBytesEd25519(manifestBytes, privateKeyMaterial)
  const signaturePath = options.outPath !== undefined
    ? resolve(options.outPath)
    : join(dirname(manifestPath), 'manifest.sig')
  await mkdir(dirname(signaturePath), { recursive: true })
  await writeFile(signaturePath, `${signature}\n`, 'utf8')
  return { manifestPath, signaturePath, signature }
}

/** Verifies an update directory's manifest schema, optional Ed25519 signature, bundle hash, and every asset hash. */
export async function runVerify(options: VerifyOptions): Promise<VerifyResult> {
  const dir = resolve(options.dir)
  const manifestPath = join(dir, 'manifest.json')
  if (!existsSync(manifestPath)) {
    throw new Error(`Missing manifest.json in ${dir}.`)
  }
  const manifestBytes = await readFile(manifestPath)
  const manifest = parseManifestJson(manifestBytes.toString('utf8'))

  if (options.runtimeVersion !== undefined || options.channel !== undefined || options.frameworkId !== undefined) {
    const compat = checkManifestCompatibility(manifest, {
      runtimeVersion: options.runtimeVersion ?? manifest.runtimeVersion,
      channel: options.channel ?? manifest.channel,
      frameworkId: options.frameworkId,
    })
    if (!compat.compatible) {
      throw new Error(compat.message)
    }
  }

  let signatureVerified = false
  if (options.publicKey !== undefined) {
    const publicKeyMaterial = await resolveKeyInput(options.publicKey)
    let signature: string
    if (options.signature !== undefined) {
      signature = existsSync(options.signature)
        ? (await readFile(options.signature, 'utf8')).trim()
        : options.signature.trim()
    } else {
      const sigFile = join(dir, 'manifest.sig')
      if (!existsSync(sigFile)) {
        throw new Error(`Missing manifest.sig in ${dir} (required when --public-key is provided).`)
      }
      signature = (await readFile(sigFile, 'utf8')).trim()
    }
    const valid = verifyEd25519Signature(manifestBytes, signature, publicKeyMaterial)
    if (!valid) {
      throw new Error('Ed25519 signature verification failed for manifest.json.')
    }
    signatureVerified = true
  }

  if (manifest.directive !== 'rollBackToEmbedded') {
    const bundleRel = manifest.bundleUrl ?? 'main.hbc'
    const bundleFile = join(dir, bundleRel.replace(/^\.\//, ''))
    if (!existsSync(bundleFile)) {
      throw new Error(`Missing bundle file ${bundleFile}.`)
    }
    const check = await verifyFileSha256(bundleFile, manifest.bundleSha256!, manifest.bundleSize)
    if (!check.ok) {
      throw new Error(`Bundle verification failed (${bundleRel}): ${check.reason}`)
    }
  }

  for (const asset of manifest.assets) {
    const assetPath = join(dir, asset.url.replace(/^\.\//, ''))
    if (!existsSync(assetPath)) {
      throw new Error(`Missing asset file ${assetPath} for "${asset.name}".`)
    }
    const check = await verifyFileSha256(assetPath, asset.sha256, asset.size)
    if (!check.ok) {
      throw new Error(`Asset verification failed (${asset.name}): ${check.reason}`)
    }
  }

  return {
    ok: true,
    manifest,
    signatureVerified,
    checkedAssets: manifest.assets.length,
  }
}

/** Collects tree-shaken assets written by `nitro-ui-bundler` into `<outDir>/assets/<assetName>`. */
async function collectPackagedAssets(
  tempAssetDir: string,
  platform: UpdatePlatform,
  outAssetsDir: string,
): Promise<UpdateAssetManifest[]> {
  if (!existsSync(tempAssetDir)) return []
  const discovered = new Map<string, { path: string; kind: UpdateAssetKind; format: string; scale?: 1 | 2 | 3 }>()

  if (platform === 'ios') {
    const entries = await readdir(tempAssetDir, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const fullDir = join(tempAssetDir, entry.name)
      if (entry.name.endsWith('.dataset')) {
        const base = entry.name.slice(0, -'.dataset'.length)
        const files = (await readdir(fullDir)).filter((f) => f !== 'Contents.json')
        const file = files[0]
        if (file === undefined) continue
        const format = extname(file).slice(1).toLowerCase()
        if (base.startsWith('nitro_font_')) {
          discovered.set(base, { path: join(fullDir, file), kind: 'font', format })
        } else {
          const scaleMatch = /^(.*)_([123])x$/.exec(base)
          const assetName = scaleMatch ? scaleMatch[1]! : base
          const scale = scaleMatch ? (Number(scaleMatch[2]) as 1 | 2 | 3) : 1
          const existing = discovered.get(assetName)
          if (existing === undefined || scale > (existing.scale ?? 0)) {
            discovered.set(assetName, { path: join(fullDir, file), kind: 'bitmap', format, scale })
          }
        }
      } else if (entry.name.endsWith('.imageset')) {
        const assetName = entry.name.slice(0, -'.imageset'.length)
        const files = (await readdir(fullDir)).filter((f) => f !== 'Contents.json')
        for (const file of files) {
          const format = extname(file).slice(1).toLowerCase()
          if (format === 'svg') {
            discovered.set(assetName, { path: join(fullDir, file), kind: 'vector', format })
          } else {
            const scaleMatch = /@([123])x\./.exec(file)
            const scale = scaleMatch ? (Number(scaleMatch[1]) as 1 | 2 | 3) : 1
            const existing = discovered.get(assetName)
            if (existing === undefined || scale > (existing.scale ?? 0)) {
              discovered.set(assetName, { path: join(fullDir, file), kind: 'bitmap', format, scale })
            }
          }
        }
      }
    }
  } else {
    const densityScales: Record<string, 1 | 2 | 3> = {
      'drawable-mdpi': 1,
      'drawable-xhdpi': 2,
      'drawable-xxhdpi': 3,
    }
    const subdirs = await readdir(tempAssetDir, { withFileTypes: true })
    for (const sub of subdirs) {
      if (!sub.isDirectory()) continue
      const subPath = join(tempAssetDir, sub.name)
      const files = await readdir(subPath)
      for (const file of files) {
        const format = extname(file).slice(1).toLowerCase()
        const assetName = basename(file, extname(file))
        if (sub.name === 'font') {
          discovered.set(assetName, { path: join(subPath, file), kind: 'font', format })
        } else if (sub.name === 'svg') {
          discovered.set(assetName, { path: join(subPath, file), kind: 'vector', format })
        } else if (densityScales[sub.name] !== undefined) {
          const scale = densityScales[sub.name]!
          const existing = discovered.get(assetName)
          if (existing === undefined || scale > (existing.scale ?? 0)) {
            discovered.set(assetName, { path: join(subPath, file), kind: 'bitmap', format, scale })
          }
        }
      }
    }
  }

  if (discovered.size === 0) return []
  await mkdir(outAssetsDir, { recursive: true })
  const assets: UpdateAssetManifest[] = []
  const sortedNames = Array.from(discovered.keys()).sort()
  for (const name of sortedNames) {
    const info = discovered.get(name)!
    const destination = join(outAssetsDir, name)
    await copyFile(info.path, destination)
    const { sha256, size } = await sha256FileHex(destination)
    const entry: UpdateAssetManifest = {
      name,
      url: `assets/${name}`,
      sha256,
      size,
      kind: info.kind,
      format: info.format,
    }
    if (info.scale !== undefined) entry.scale = info.scale
    assets.push(entry)
  }
  return assets
}

/** Builds a self-hostable OTA update directory (`main.hbc`, `assets/`, `manifest.json`, optional `manifest.sig`). */
/**
 * The Hermes compiler package. `nitro-hermes` is a dependency of `nitro-ui-bundler`, not of the
 * app, so an isolated install (bun's default for a workspace) links it only beside the bundler:
 * the app's own copy wins when it lists one, and the bundler's is used otherwise.
 */
export function resolveHermes(requireFromApp: NodeJS.Require, bundlerPkgPath: string): string {
  try {
    return requireFromApp.resolve('nitro-hermes')
  } catch {
    return createRequire(bundlerPkgPath).resolve('nitro-hermes')
  }
}

/**
 * The folder the app's native build bundles its JavaScript from. The bundle's text, and so the
 * static framework's id, depends on the working folder (the bundler records module paths relative
 * to it), and a phone runs an update only when its framework id matches the binary's. Xcode runs
 * the Bundle JavaScript phase in the Xcode project's folder, `ios/`; the Android Gradle plugin runs
 * it in the app root.
 */
export function nativeBundleDir(appRoot: string, platform: UpdatePlatform): string {
  const ios = join(appRoot, 'ios')
  return platform === 'ios' && existsSync(ios) ? ios : appRoot
}

export async function runBundle(options: BundleCliOptions): Promise<BundleCliResult> {
  const appRoot = resolve(options.appRoot ?? process.cwd())
  const entryPath = resolve(appRoot, options.entry)
  const outDir = resolve(options.outDir)
  const channel = options.channel ?? 'production'
  const updateId = options.id ?? randomUUID()
  const useStaticFramework = options.staticFramework ?? true

  // Resolve app.json bundler plugins if present in appRoot, and append nitro-updates/bundler-plugin.
  const pluginEntries: (string | [string, unknown])[] = []
  const appJsonPath = join(appRoot, 'app.json')
  let reactCompiler = options.reactCompiler
  if (existsSync(appJsonPath)) {
    const parsed = JSON.parse(await readFile(appJsonPath, 'utf8')) as {
      reactCompiler?: boolean
      bundler?: { plugins?: (string | [string, unknown])[] }
    }
    if (reactCompiler === undefined && typeof parsed.reactCompiler === 'boolean') {
      reactCompiler = parsed.reactCompiler
    }
    if (Array.isArray(parsed.bundler?.plugins)) {
      pluginEntries.push(...parsed.bundler.plugins)
    }
  }
  const otaPluginPath = resolve(dirname(fileURLToPath(import.meta.url)), 'bundlerPlugin.ts')
  if (!pluginEntries.some((entry) => {
    const spec = typeof entry === 'string' ? entry : entry[0]
    return spec === 'nitro-updates/bundler-plugin' || spec === otaPluginPath
  })) {
    pluginEntries.push(otaPluginPath)
  }
  const appPlugins = { root: appRoot, entries: pluginEntries }

  const requireFromApp = createRequire(join(appRoot, 'package.json'))
  const bundlerRelease = (await import(requireFromApp.resolve('nitro-ui-bundler/release'))) as {
    compilerFlags: string[]
    bundleRelease: (
      entry: string,
      file: string,
      assetCatalog?: string,
      androidAssetsDirectory?: string,
      platform?: UpdatePlatform,
      reactCompiler?: boolean,
      appPlugins?: { root: string; entries: (string | [string, unknown])[] },
    ) => Promise<void>
    bundleStaticFramework: (
      entry: string,
      file: string,
      frameworkSource: string,
      assetsDirectory: string,
      platform?: UpdatePlatform,
      reactCompiler?: boolean,
      appPlugins?: { root: string; entries: (string | [string, unknown])[] },
    ) => Promise<void>
  }

  await mkdir(outDir, { recursive: true })
  const tempDir = await mkdtemp(join(outDir, '.nitro-updates-build-'))
  const tempAssetsDir = join(tempDir, options.platform === 'ios' ? 'NitroUIImages.xcassets' : 'android-assets')
  const bundlePath = join(outDir, 'main.hbc')
  let frameworkId = options.frameworkId
  const previousCwd = process.cwd()

  try {
    // Bundle from the folder the app's native build bundles from, so the framework id matches.
    process.chdir(nativeBundleDir(appRoot, options.platform))
    if (useStaticFramework) {
      const bundlerPkgPath = requireFromApp.resolve('nitro-ui-bundler/package.json')
      const staticFrameworkModulePath = join(dirname(bundlerPkgPath), 'src/staticFramework.ts')
      if (existsSync(staticFrameworkModulePath)) {
        const { splitStaticFramework } = (await import(pathToFileURL(staticFrameworkModulePath).href)) as {
          splitStaticFramework: (
            entry: string,
            opts: Record<string, unknown>,
            sourceMaps?: boolean,
          ) => Promise<{ framework: string; app: string }>
        }
        const { hermescPath } = (await import(resolveHermes(requireFromApp, bundlerPkgPath))) as { hermescPath: string }
        const assetOption = options.platform === 'ios'
          ? { assetCatalog: tempAssetsDir }
          : { androidAssetsDirectory: tempAssetsDir }
        const split = await splitStaticFramework(entryPath, {
          ...assetOption,
          mode: 'production',
          platform: options.platform,
          reactCompiler,
          appPlugins,
        })
        const match = FRAMEWORK_ID_RE.exec(split.framework)
        if (match !== null && frameworkId === undefined) {
          frameworkId = match[1]!.toLowerCase()
        }
        const appJsPath = join(tempDir, 'main.js')
        await writeFile(appJsPath, split.app, 'utf8')
        const exitCode = await new Promise<number>((resolveExit, rejectExit) => {
          const child = spawn(
            hermescPath,
            [...bundlerRelease.compilerFlags, '-emit-binary', '-out', bundlePath, appJsPath],
            { cwd: tempDir, stdio: 'inherit' },
          )
          child.on('error', rejectExit)
          child.on('close', (code) => resolveExit(code ?? 1))
        })
        if (exitCode !== 0) {
          throw new Error(`hermesc exited with status ${exitCode}.`)
        }
      } else {
        const frameworkCPath = join(tempDir, 'framework.c')
        await bundlerRelease.bundleStaticFramework(
          entryPath,
          bundlePath,
          frameworkCPath,
          tempAssetsDir,
          options.platform,
          reactCompiler,
          appPlugins,
        )
        if (frameworkId === undefined && existsSync(frameworkCPath)) {
          const cSource = await readFile(frameworkCPath, 'utf8')
          const match = /"([0-9a-f]{64})"/i.exec(cSource)
          if (match !== null) frameworkId = match[1]!.toLowerCase()
        }
      }
    } else {
      await bundlerRelease.bundleRelease(
        entryPath,
        bundlePath,
        options.platform === 'ios' ? tempAssetsDir : undefined,
        options.platform === 'android' ? tempAssetsDir : undefined,
        options.platform,
        reactCompiler,
        appPlugins,
      )
    }
    // Back to the caller's folder before anything reads a path the caller gave relative to it.
    process.chdir(previousCwd)

    const { sha256: bundleSha256, size: bundleSize } = await sha256FileHex(bundlePath)
    const assets = await collectPackagedAssets(tempAssetsDir, options.platform, join(outDir, 'assets'))

    const manifest: UpdateManifest = {
      schemaVersion: 1,
      id: updateId,
      runtimeVersion: options.runtimeVersion,
      ...(frameworkId !== undefined ? { frameworkId } : {}),
      channel,
      platform: options.platform,
      createdAt: new Date().toISOString(),
      ...(options.baseUrl !== undefined ? { baseUrl: options.baseUrl } : {}),
      directive: 'update',
      bundleUrl: 'main.hbc',
      bundleSha256,
      bundleSize,
      assets,
    }

    const manifestPath = join(outDir, 'manifest.json')
    const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`
    await writeFile(manifestPath, manifestJson, 'utf8')

    let signaturePath: string | undefined
    let signature: string | undefined
    if (options.privateKey !== undefined) {
      const signed = await runSign({ manifestPath, privateKey: options.privateKey })
      signaturePath = signed.signaturePath
      signature = signed.signature
    }

    return { outDir, manifestPath, signaturePath, bundlePath, manifest, signature }
  } finally {
    process.chdir(previousCwd)
    await rm(tempDir, { recursive: true, force: true })
  }
}

// ---------------------------------------------------------------------------
// Argument parsing & CLI entrypoint
// ---------------------------------------------------------------------------

function parseFlags(argv: readonly string[]): { flags: Record<string, string | boolean>; positional: string[] } {
  const flags: Record<string, string | boolean> = {}
  const positional: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (!arg.startsWith('--')) {
      positional.push(arg)
      continue
    }
    const eqIndex = arg.indexOf('=')
    if (eqIndex !== -1) {
      flags[arg.slice(2, eqIndex)] = arg.slice(eqIndex + 1)
      continue
    }
    const key = arg.slice(2)
    if (key.startsWith('no-')) {
      flags[key.slice(3)] = false
      continue
    }
    const next = argv[i + 1]
    if (next !== undefined && !next.startsWith('--')) {
      flags[key] = next
      i++
    } else {
      flags[key] = true
    }
  }
  return { flags, positional }
}

function requireStringFlag(flags: Record<string, string | boolean>, name: string): string {
  const val = flags[name]
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new Error(`Missing required option --${name}.`)
  }
  return val
}

function optionalStringFlag(flags: Record<string, string | boolean>, name: string): string | undefined {
  const val = flags[name]
  return typeof val === 'string' && val.trim().length > 0 ? val : undefined
}

const USAGE = `Usage: nitro-updates <command> [options]

Commands:
  keygen  [--out-dir <dir>] [--json]
          Generate an Ed25519 key pair for signing OTA manifests.

  bundle  --entry <file> --platform <ios|android> --runtime-version <ver> --out <dir>
          [--channel <name>] [--id <id>] [--base-url <url>] [--private-key <path|base64>]
          [--no-static-framework] [--framework-id <sha256>] [--app-root <dir>]
          Build a self-hostable OTA update directory (main.hbc, assets/, manifest.json, manifest.sig).

  sign    --manifest <path> --private-key <path|base64> [--out <sigPath>]
          Sign a manifest.json file with Ed25519 and write manifest.sig.

  verify  --dir <updateDir> [--public-key <path|base64>] [--signature <path|base64>]
          [--runtime-version <ver>] [--channel <name>] [--framework-id <sha256>]
          Verify manifest schema, Ed25519 signature, bundle hash, and every asset hash.`

export async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv
  if (command === undefined || command === '--help' || command === '-h') {
    console.log(USAGE)
    return 0
  }

  const { flags } = parseFlags(rest)

  switch (command) {
    case 'keygen': {
      const outDir = optionalStringFlag(flags, 'out-dir')
      const result = await runKeygen({ outDir, json: flags.json === true })
      if (flags.json === true) {
        console.log(JSON.stringify({
          publicKeyBase64: result.publicKeyBase64,
          publicKeyPem: result.publicKeyPem,
          ...(result.outDir !== undefined ? { outDir: result.outDir } : { privateKeyPem: result.privateKeyPem }),
        }, null, 2))
      } else if (result.outDir !== undefined) {
        console.log(`Wrote Ed25519 key pair to ${result.outDir}`)
        console.log(`publicKeyBase64: ${result.publicKeyBase64}`)
      } else {
        console.log(`publicKeyBase64: ${result.publicKeyBase64}`)
        console.log(result.publicKeyPem.trim())
        console.log(result.privateKeyPem.trim())
      }
      return 0
    }

    case 'bundle': {
      const platform = requireStringFlag(flags, 'platform')
      if (platform !== 'ios' && platform !== 'android') {
        throw new Error(`Invalid --platform "${platform}". Expected "ios" or "android".`)
      }
      const result = await runBundle({
        entry: requireStringFlag(flags, 'entry'),
        platform,
        runtimeVersion: requireStringFlag(flags, 'runtime-version'),
        outDir: requireStringFlag(flags, 'out'),
        channel: optionalStringFlag(flags, 'channel'),
        id: optionalStringFlag(flags, 'id'),
        baseUrl: optionalStringFlag(flags, 'base-url'),
        privateKey: optionalStringFlag(flags, 'private-key'),
        staticFramework: flags['static-framework'] === false ? false : true,
        frameworkId: optionalStringFlag(flags, 'framework-id'),
        reactCompiler: flags['react-compiler'] === 'false' ? false : flags['react-compiler'] === false ? false : undefined,
        appRoot: optionalStringFlag(flags, 'app-root'),
      })
      const bundleStat = await stat(result.bundlePath)
      console.log(`Built OTA update ${result.manifest.id} (${result.manifest.platform}/${result.manifest.channel})`)
      console.log(`  bundle:    ${result.bundlePath} (${bundleStat.size} bytes)`)
      console.log(`  assets:    ${result.manifest.assets.length}`)
      if (result.manifest.frameworkId !== undefined) {
        console.log(`  framework: ${result.manifest.frameworkId}`)
      }
      console.log(`  manifest:  ${result.manifestPath}`)
      if (result.signaturePath !== undefined) {
        console.log(`  signature: ${result.signaturePath}`)
      }
      return 0
    }

    case 'sign': {
      const result = await runSign({
        manifestPath: requireStringFlag(flags, 'manifest'),
        privateKey: requireStringFlag(flags, 'private-key'),
        outPath: optionalStringFlag(flags, 'out'),
      })
      console.log(`Signed ${result.manifestPath} -> ${result.signaturePath}`)
      console.log(`signature: ${result.signature}`)
      return 0
    }

    case 'verify': {
      const publicKeyRaw = optionalStringFlag(flags, 'public-key')
      const result = await runVerify({
        dir: requireStringFlag(flags, 'dir'),
        publicKey: publicKeyRaw,
        signature: optionalStringFlag(flags, 'signature'),
        runtimeVersion: optionalStringFlag(flags, 'runtime-version'),
        channel: optionalStringFlag(flags, 'channel'),
        frameworkId: optionalStringFlag(flags, 'framework-id'),
      })
      const keyPreview = publicKeyRaw !== undefined
        ? extractRawEd25519PublicKeyBase64(await resolveKeyInput(publicKeyRaw)).slice(0, 12) + '...'
        : 'none'
      console.log(`Verified update ${result.manifest.id} (${result.manifest.platform}/${result.manifest.channel})`)
      console.log(`  signature: ${result.signatureVerified ? `valid (${keyPreview})` : 'skipped (no --public-key)'}`)
      console.log(`  assets:    ${result.checkedAssets} verified`)
      return 0
    }

    default:
      throw new Error(`Unknown command "${command}".\n\n${USAGE}`)
  }
}

const isDirectRun =
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))

if (isDirectRun) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error))
      process.exitCode = 1
    })
}

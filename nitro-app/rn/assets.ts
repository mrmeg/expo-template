/**
 * React Native's asset ids.
 *
 * Metro's `require('./photo.png')` gives a number, and code tells a bundled
 * picture from a remote one by `typeof source === 'number'`. NitroUI's import
 * of the same file gives an `ImageLoader`, so the bundler plugin passes each
 * required image through `registerAsset`, and `Image` reads the loader back.
 */
const assets: unknown[] = []
const ids = new Map<unknown, number>()

/** The id of a bundled asset. One asset keeps one id. */
export function registerAsset(asset: unknown): number {
  let id = ids.get(asset)
  if (id === undefined) {
    id = assets.push(asset)
    ids.set(asset, id)
  }
  return id
}

export function assetFor(id: number): unknown {
  return assets[id - 1]
}

/** What `Image.resolveAssetSource` puts in `uri`, so the id survives a round trip through a `{ uri }` source. */
export const ASSET_SCHEME = 'asset:'

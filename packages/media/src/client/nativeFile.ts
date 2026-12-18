/**
 * Web/default stand-in for `./nativeFile.native.ts`. A browser uploads a
 * `Blob`, which knows its own size and goes out through `fetch`, so the client
 * never reaches either function here: `resolveUploadSize` and `upload` both
 * check `Platform.OS` first.
 */

export async function statNativeFileSize(_uri: string): Promise<number | undefined> {
  return undefined;
}

export async function uploadNative(
  _uploadUrl: string,
  _fileUri: string,
  _contentType: string,
): Promise<void> {
  throw new Error("Uploading a file by its URI needs a native build. On the web, pass a Blob or a File.");
}

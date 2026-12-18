/**
 * Reading and sending a file by its native URI. Both need `expo-file-system`,
 * which only a native build has, so they live in this `.native` file and
 * `./nativeFile.ts` stands in everywhere else: a web bundle, the Expo one or
 * another bundler's, then never resolves the module at all.
 */

/** Byte size of the file at `uri`, or `undefined` when it has none to report. */
export async function statNativeFileSize(uri: string): Promise<number | undefined> {
  // Lazy so the module loads with the first upload, not with the client.
  const { File: FileSystemFile } = await import("expo-file-system");
  const size = new FileSystemFile(uri).size;
  return typeof size === "number" && size > 0 ? size : undefined;
}

/** PUTs the file at `fileUri` to a signed upload URL, streamed from disk. */
export async function uploadNative(
  uploadUrl: string,
  fileUri: string,
  contentType: string,
): Promise<void> {
  const [{ File }, { fetch: expoFetch }] = await Promise.all([
    import("expo-file-system"),
    import("expo/fetch"),
  ]);
  const file = new File(fileUri);
  const response = await expoFetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!response.ok) {
    throw new Error(`Upload failed: ${response.status} ${response.statusText}`);
  }
}

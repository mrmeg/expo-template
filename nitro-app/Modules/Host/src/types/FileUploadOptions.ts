export interface FileUploadOptions {
  url: string
  fileUri: string
  method: string
  contentType: string
  /** Optional JSON-encoded Record<string, string> headers. */
  headersJson?: string
}

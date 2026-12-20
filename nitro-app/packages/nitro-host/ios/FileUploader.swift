internal import Foundation
internal import NitroModules

/// Streams local files directly from disk with `URLSession.uploadTask(with:fromFile:)`,
/// reporting upload progress and supporting cancellation by task id.
final class FileUploader: NSObject, URLSessionDataDelegate {
  static let shared = FileUploader()

  private struct ActiveUpload {
    let taskId: String
    let task: URLSessionUploadTask
    let onProgress: (any Callback<FileUploadProgress, Void>)?
    let resolve: (FileUploadResult) -> Void
    let reject: (Error) -> Void
    var responseData: Data
  }

  private let lock = NSLock()
  private var byTaskIdentifier: [Int: ActiveUpload] = [:]
  private var taskIdentifierById: [String: Int] = [:]
  private lazy var session: URLSession = {
    let config = URLSessionConfiguration.default
    config.waitsForConnectivity = false
    let delegateQueue = OperationQueue()
    delegateQueue.maxConcurrentOperationCount = 1
    delegateQueue.name = "com.mrmeg.host.uploader"
    return URLSession(configuration: config, delegate: self, delegateQueue: delegateQueue)
  }()

  func upload(
    taskId: String,
    options: FileUploadOptions,
    onProgress: (any Callback<FileUploadProgress, Void>)?,
    resolve: @escaping (FileUploadResult) -> Void,
    reject: @escaping (Error) -> Void
  ) {
    let targetURL: URL
    let fileURL: URL
    do {
      guard let parsed = URL(string: options.url), parsed.scheme != nil else {
        throw RuntimeError("Invalid upload URL: \(options.url)")
      }
      targetURL = parsed
      fileURL = try MediaSourceResolver.resolveLocalFileURL(options.fileUri)
      guard FileManager.default.fileExists(atPath: fileURL.path) else {
        throw RuntimeError("Upload file does not exist: \(options.fileUri)")
      }
    } catch {
      reject(error)
      return
    }

    var request = URLRequest(url: targetURL)
    request.httpMethod = options.method.isEmpty ? "PUT" : options.method
    for (key, value) in MediaSourceResolver.parseHeaders(options.headersJson) {
      request.setValue(value, forHTTPHeaderField: key)
    }
    if options.contentType.isEmpty == false {
      request.setValue(options.contentType, forHTTPHeaderField: "Content-Type")
    }

    let task = session.uploadTask(with: request, fromFile: fileURL)
    let entry = ActiveUpload(
      taskId: taskId,
      task: task,
      onProgress: onProgress,
      resolve: resolve,
      reject: reject,
      responseData: Data()
    )
    lock.lock()
    byTaskIdentifier[task.taskIdentifier] = entry
    taskIdentifierById[taskId] = task.taskIdentifier
    lock.unlock()

    task.resume()
  }

  func cancel(taskId: String) {
    lock.lock()
    let task = taskIdentifierById[taskId].flatMap { byTaskIdentifier[$0]?.task }
    lock.unlock()
    task?.cancel()
  }

  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    didSendBodyData bytesSent: Int64,
    totalBytesSent: Int64,
    totalBytesExpectedToSend: Int64
  ) {
    lock.lock()
    let callback = byTaskIdentifier[task.taskIdentifier]?.onProgress
    lock.unlock()
    guard let callback else { return }
    let progress = FileUploadProgress(
      bytesSent: Double(totalBytesSent),
      totalBytes: Double(max(totalBytesExpectedToSend, totalBytesSent))
    )
    DispatchQueue.main.async {
      callback.callAndForget(progress)
    }
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    lock.lock()
    if var entry = byTaskIdentifier[dataTask.taskIdentifier] {
      entry.responseData.append(data)
      byTaskIdentifier[dataTask.taskIdentifier] = entry
    }
    lock.unlock()
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    lock.lock()
    guard let entry = byTaskIdentifier.removeValue(forKey: task.taskIdentifier) else {
      lock.unlock()
      return
    }
    taskIdentifierById.removeValue(forKey: entry.taskId)
    lock.unlock()

    if let error {
      let nsError = error as NSError
      if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled {
        entry.reject(RuntimeError("Upload cancelled."))
      } else {
        entry.reject(RuntimeError(error.localizedDescription))
      }
      return
    }

    let statusCode = (task.response as? HTTPURLResponse)?.statusCode ?? 0
    let body = String(data: entry.responseData, encoding: .utf8) ?? ""
    entry.resolve(FileUploadResult(status: Double(statusCode), ok: statusCode >= 200 && statusCode < 300, body: body))
  }
}

/**
 * `expo-speech-recognition`'s native module, by name. The package throws at
 * import in a build without its native half, so it is not imported: an app that
 * leaves it out has no module and shows no button. Native only.
 */
import { requireOptionalNativeModule } from "expo";

interface Subscription {
  remove(): void;
}

export interface SpeechModule {
  isRecognitionAvailable(): boolean;
  supportsOnDeviceRecognition(): boolean;
  /** The microphone alone. */
  requestMicrophonePermissionsAsync(): Promise<{ granted: boolean }>;
  getMicrophonePermissionsAsync(): Promise<{ granted: boolean }>;
  /** iOS: Apple's own question, which says that speech goes to Apple. */
  requestSpeechRecognizerPermissionsAsync(): Promise<{ granted: boolean }>;
  getSupportedLocales(options: { androidRecognitionServicePackage?: string }): Promise<{ locales: string[]; installedLocales: string[] }>;
  getDefaultRecognitionService(): { packageName: string };
  androidTriggerOfflineModelDownload(options: { locale: string }): Promise<{ status: string }>;
  start(options: Record<string, unknown>): void;
  stop(): void;
  abort(): void;
  addListener(event: "start" | "end" | "nomatch", listener: () => void): Subscription;
  addListener(event: "result", listener: (event: { isFinal: boolean; results: { transcript: string }[] }) => void): Subscription;
  addListener(event: "error", listener: (event: { error: string; message: string }) => void): Subscription;
}

export const speechModule = (): SpeechModule | null => requireOptionalNativeModule<SpeechModule>("ExpoSpeechRecognition");

import { requireOptionalNativeModule } from "expo";
import { speechModule } from "./speechModule";

/** Whether this build and device can turn speech into text. Cheap: it decides whether to draw the button. */
export function hasRecognizer(): boolean {
  try {
    const speech = speechModule();
    return !!speech && (speech.isRecognitionAvailable() || speech.supportsOnDeviceRecognition());
  } catch {
    return false;
  }
}

/** Whether `expo-audio` is in this build, to record a take for `transcribe`. */
export function hasRecorder(): boolean {
  return !!requireOptionalNativeModule("ExpoAudio") && !!requireOptionalNativeModule("FileSystem");
}

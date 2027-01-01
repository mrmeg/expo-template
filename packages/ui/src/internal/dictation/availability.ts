import { pageMayListen, speechRecognitionClass } from "./webSpeech";

/** Whether this browser can turn speech into text. Cheap: it decides whether to draw the button. */
export function hasRecognizer(): boolean {
  return !!speechRecognitionClass();
}

/** Whether this browser can record a take for `transcribe`. */
export function hasRecorder(): boolean {
  return pageMayListen() && typeof MediaRecorder !== "undefined" && typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

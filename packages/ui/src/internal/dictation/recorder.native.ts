/** A take on a phone, with `expo-audio`. The file is deleted as soon as it is read, or dropped. */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { DictationError, type DictationRecorder } from "../../lib/dictation";
import { inForeground, isAway } from "./inForeground";

/** The part of `expo-audio`'s native module a take needs. */
interface AudioModule {
  requestRecordingPermissionsAsync(): Promise<{ granted: boolean }>;
  setAudioModeAsync(mode: { allowsRecording: boolean; playsInSilentMode?: boolean }): Promise<void>;
  AudioRecorder: new (options: object) => {
    readonly uri: string | null;
    readonly isRecording: boolean;
    prepareToRecordAsync(): Promise<void>;
    record(): void;
    stop(): Promise<void>;
    release(): void;
  };
}
type ExpoFileSystem = typeof import("expo-file-system");

/** Speech needs no more, and a minute stays near 250 kB. */
const SOUND = { extension: ".m4a", sampleRate: 16_000, numberOfChannels: 1, bitRate: 32_000, isMeteringEnabled: false };
const OPTIONS = Platform.OS === "ios"
  ? { ...SOUND, outputFormat: "aac ", audioQuality: 64 }
  : { ...SOUND, outputFormat: "mpeg4", audioEncoder: "aac" };

/**
 * By name, as `speechModule.ts` does: `TextInput` is in the barrel, which may
 * not import a media package, or every app would have to install it.
 */
function load(): { audio: AudioModule; files: ExpoFileSystem } | null {
  const audio = requireOptionalNativeModule<AudioModule>("ExpoAudio");
  if (!audio) return null;
  try {
    return { audio, files: require("expo-file-system") as ExpoFileSystem };
  } catch {
    return null;
  }
}

/** iOS records only in a session that says so; Android has no such thing. */
const listen = async (audio: AudioModule, on: boolean) => {
  if (Platform.OS === "ios") await audio.setAudioModeAsync(on ? { allowsRecording: true, playsInSilentMode: true } : { allowsRecording: false });
};

/**
 * Settles when the last take is done with the microphone. One take at a time,
 * from its audio mode to its cleanup: iOS stops every recorder when the mode
 * is turned off.
 */
let free: Promise<void> = Promise.resolve();

export const recorder: DictationRecorder = {
  async start(signal) {
    const loaded = load();
    if (!loaded) throw new DictationError("unavailable");
    const { audio, files } = loaded;
    if (!(await audio.requestRecordingPermissionsAsync()).granted) throw new DictationError("not_allowed");
    const previous = free;
    let release!: () => void;
    free = new Promise((resolve) => { release = resolve; });
    await previous;
    if (signal.aborted || !(await inForeground()) || signal.aborted) {
      release();
      return null;
    }
    let recording: InstanceType<AudioModule["AudioRecorder"]>;
    try {
      recording = new audio.AudioRecorder(OPTIONS);
    } catch (error) {
      release();
      throw error;
    }
    const close = async () => {
      try {
        if (recording.isRecording) await recording.stop();
      } finally {
        await listen(audio, false).catch(() => {});
        release();
      }
    };
    const discard = () => {
      try {
        if (recording.uri) new files.File(recording.uri).delete();
      } catch {
        // Already gone.
      }
      recording.release();
    };
    try {
      await listen(audio, true);
      await recording.prepareToRecordAsync();
      // Called off, or the app left, while it was getting ready.
      if (signal.aborted || isAway()) {
        await close().catch(() => {});
        discard();
        return null;
      }
      recording.record();
    } catch (error) {
      await close().catch(() => {});
      discard();
      throw error;
    }
    return {
      async stop() {
        try {
          await close();
          if (!recording.uri) throw new DictationError("failed");
          return { audio: await new files.File(recording.uri).base64(), mimeType: "audio/mp4" };
        } finally {
          discard();
        }
      },
      cancel: () => void close().catch(() => {}).finally(discard),
    };
  },
};

/** The Web Speech API as this kit uses it; TypeScript's DOM types leave it out. */
export interface WebRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void) | null;
}

interface LocalOptions {
  langs: string[];
  processLocally: true;
}

export interface WebRecognitionClass {
  new (): WebRecognition;
  available?(options: LocalOptions): Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  install?(options: LocalOptions): Promise<boolean>;
}

/** False where the server's `Permissions-Policy` header keeps the microphone from this page. Chrome and Edge can say; others are taken to allow it. */
export function pageMayListen(): boolean {
  if (typeof window === "undefined" || !window.isSecureContext) return false;
  const { featurePolicy } = (window.document ?? {}) as { featurePolicy?: { allowsFeature(name: string): boolean } };
  return featurePolicy?.allowsFeature("microphone") ?? true;
}

export function speechRecognitionClass(): WebRecognitionClass | null {
  if (!pageMayListen()) return null;
  const scope = window as { SpeechRecognition?: WebRecognitionClass; webkitSpeechRecognition?: WebRecognitionClass };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

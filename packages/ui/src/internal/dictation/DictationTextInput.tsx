/**
 * `TextInput` with a microphone button. Light on purpose: what listens, records
 * and asks (`dictationEngine.ts`) is fetched when the button is first pressed.
 */
import { useEffect, useRef, useState, type ComponentType } from "react";
import { AccessibilityInfo, ActivityIndicator, AppState, Platform, Pressable, StyleSheet, View, type Insets, type ViewStyle } from "react-native";
import { Icon } from "../../components/Icon";
import { StyledText } from "../../components/StyledText";
import type { TextInput } from "../../components/TextInput";
import { spacing } from "../../constants/spacing";
import { useHydrated } from "../../hooks/useHydrated";
import { useTheme } from "../../hooks/useTheme";
import { DictationError, insertSpokenText, type Dictation, type DictationErrorCode, type DictationSnapshot } from "../../lib/dictation";
import { readDictationConsent, saveDictationConsent } from "../../lib/dictationConsent";
import { hapticSelection } from "../../lib/haptics";
import { verticalSlopFor, WebHitTarget } from "../../lib/webHitTarget";
import { WebStatus } from "../../lib/webStatus";
import { copy, type FieldEditor, type FieldExtras } from "../textInput/shared";
import { hasRecognizer, hasRecorder } from "./availability";
import { loadDictationEngine, type DictationEngine } from "./loadEngine";

type TextInputCustomProps = React.ComponentProps<typeof TextInput>;

const IDLE: DictationSnapshot = { state: "idle", interim: "", error: null };
const CARET_SETTLES_MS = 250;
const NUMERIC = /^(?:numeric|decimal|tel|number-pad|decimal-pad|phone-pad|numbers-and-punctuation)$/;

const ERROR_COPY: Readonly<Record<DictationErrorCode, () => string>> = {
  not_allowed: () => copy("dictation.error.notAllowed", "Dictation isn't allowed here. You can change that in settings."),
  language_unsupported: () => copy("dictation.error.languageUnsupported", "Dictation doesn't support this language here."),
  model_downloading: () => copy("dictation.error.modelDownloading", "Your phone is getting this language ready. Try again in a few minutes."),
  network: () => copy("dictation.error.network", "Dictation needs a connection right now."),
  transcription_failed: () => copy("dictation.error.transcriptionFailed", "That couldn't be turned into text. Try again."),
  unavailable: () => copy("dictation.error.unavailable", "Dictation isn't available right now."),
  failed: () => copy("dictation.error.failed", "Dictation stopped. Try again."),
};
const errorText = (code: DictationErrorCode) => ERROR_COPY[code]();

const deviceLocale = () =>
  (Platform.OS === "web" ? navigator.language : undefined) || Intl.DateTimeFormat().resolvedOptions().locale || "en-US";

interface ConsentRequest {
  open: boolean;
  service: string;
  upload: boolean;
  /** Null: the question went away unanswered. */
  answer: (allowed: boolean | null) => void;
}

export function DictationTextInput({ Field, dictation, transcribe, locale, onDictationError, ...props }: TextInputCustomProps & {
  Field: ComponentType<TextInputCustomProps & FieldExtras>;
}) {
  const { theme } = useTheme();
  const hydrated = useHydrated();
  const [usable, setUsable] = useState(false);
  const [engine, setEngine] = useState<DictationEngine | null>(null);
  const [snapshot, setSnapshot] = useState<DictationSnapshot>(IDLE);
  const [consent, setConsent] = useState<ConsentRequest | null>(null);
  const editor = useRef<FieldEditor>(null);
  const session = useRef<Dictation | null>(null);
  const mounted = useRef(true);
  /** The press that counts. Raised by the next one, and by whatever calls it off while the engine is still loading. */
  const attempt = useRef(0);
  /** What the button does now: a second press can come before the first one is drawn. */
  const current = useRef<DictationSnapshot>(IDLE);
  const question = useRef<ConsentRequest["answer"] | null>(null);
  /** Where the last words ended: the next ones follow, unless the text or caret changed since. */
  const inserted = useRef<{ text: string; caret: number; from: string; before: number; at: number } | null>(null);

  const service = transcribe?.service;
  const offered = !!dictation && hydrated && props.editable !== false && !props.secureTextEntry
    && !NUMERIC.test(props.inputMode ?? "") && !NUMERIC.test(props.keyboardType ?? "");

  useEffect(() => {
    if (!offered) return;
    let wanted = true;
    const look = async () => hasRecognizer()
      || (service !== undefined && hasRecorder() && (await readDictationConsent(service)) !== false);
    look().then((result) => wanted && setUsable(result), () => wanted && setUsable(false));
    return () => { wanted = false; };
  }, [offered, service]);

  const show = (next: DictationSnapshot) => {
    current.current = next;
    setSnapshot(next);
  };
  /** Whatever there is so far: an engine on its way, a question, a microphone. */
  const callOff = () => {
    session.current?.cancel();
    attempt.current += 1;
    question.current?.(null);
    if (current.current.state === "starting") show(IDLE);
  };

  // No button, no microphone: a field that is disabled, hidden or gone stops listening.
  useEffect(() => {
    if (!offered) callOff();
  }, [offered]);
  // A recording was allowed for one service: with another, or none, it is dropped.
  useEffect(() => () => {
    if (!hasRecognizer()) callOff();
  }, [service]);
  useEffect(() => {
    mounted.current = true;
    // In the background, or in another tab, nobody is dictating.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      const { state: doing } = current.current;
      // Already recorded and on its way: nothing listens, and the words still come.
      if (doing === "transcribing") return;
      if (doing !== "starting") return session.current?.finish();
      // Android reports this for its own permission question too. Whether the
      // app is really gone is looked at before the microphone opens.
      if (!session.current || Platform.OS !== "android") callOff();
    });
    return () => {
      mounted.current = false;
      subscription.remove();
      attempt.current += 1;
      question.current?.(null);
      session.current?.cancel();
      session.current = null;
    };
  }, []);

  const askConsent = async (name: string, mine: number): Promise<boolean> => {
    const upload = !hasRecognizer();
    if (await readDictationConsent(name)) return true;
    // Called off while that was read: the sheet is for the press that counts.
    if (mine !== attempt.current) return false;
    let answer!: ConsentRequest["answer"];
    const allowed = await new Promise<boolean | null>((resolve) => {
      answer = resolve;
      question.current = answer;
      setConsent({ open: true, service: name, upload, answer });
    });
    if (question.current === answer) question.current = null;
    setConsent((request) => (request?.answer === answer ? { ...request, open: false } : request));
    if (allowed === null) return false;
    // Saying no to a recording ends the offer. A no to the system's own service
    // is for now: the button stays, and asks again.
    if (allowed || upload) await saveDictationConsent(name, allowed);
    if (!allowed && upload) setUsable(false);
    return allowed;
  };

  const insert = (words: string) => {
    const field = editor.current;
    if (!field) return;
    const last = inserted.current;
    const shown = field.getText();
    // Two sentences can come at once, before the app's value has the first.
    const text = last?.from === shown && Date.now() - last.at < 100 ? last.text : shown;
    const caret = last?.text === text ? { start: last.caret, end: last.caret } : field.getSelection();
    const next = insertSpokenText(text, caret ?? { start: text.length, end: text.length }, words, {
      maxLength: props.maxLength,
      multiline: props.multiline,
      locale: locale ?? deviceLocale(),
    });
    if (next.text === text) return;
    inserted.current = { ...next, from: shown, before: caret?.start ?? text.length, at: Date.now() };
    field.setText(next.text, next.caret);
  };

  const report = (next: DictationSnapshot) => {
    if (!mounted.current) return;
    show(next);
    // It opened while the app was on its way out.
    if (next.state === "listening" && AppState.currentState === "background") return session.current?.finish();
    if (!next.error) return;
    onDictationError?.(next.error);
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(errorText(next.error.code));
  };

  // The session outlives the render that started it, so it calls the latest of each.
  const latest = useRef({ askConsent, insert, report, transcribe });
  useEffect(() => {
    latest.current = { askConsent, insert, report, transcribe };
  });

  const press = async () => {
    hapticSelection();
    const { state: doing } = current.current;
    if (doing === "starting") return callOff();
    if (doing !== "idle" && doing !== "error") return session.current?.toggle();
    const mine = attempt.current += 1;
    session.current?.cancel();
    session.current = null;
    show({ state: "starting", interim: "", error: null });
    try {
      const loaded = engine ?? await loadDictationEngine();
      if (mine !== attempt.current) return;
      setEngine(loaded);
      // Spoken where the caret is now, not where the last dictation ended.
      inserted.current = null;
      session.current = loaded.createDictation({
        locale: locale ?? deviceLocale(),
        recognizer: hasRecognizer() ? loaded.recognizer : null,
        recorder: loaded.recorder,
        transcribe: transcribe && {
          service: transcribe.service,
          transcribe: (take) => {
            // The latest function, as long as it is for whom the person was asked about.
            const now = latest.current.transcribe;
            if (now?.service !== transcribe.service) throw new DictationError("unavailable");
            return now.transcribe(take);
          },
        },
        askConsent: (name) => latest.current.askConsent(name, mine),
        onFinal: (words) => latest.current.insert(words),
        onChange: (next) => {
          if (mine === attempt.current) latest.current.report(next);
        },
      });
      session.current.toggle();
    } catch (cause) {
      if (mine === attempt.current) report({ state: "error", interim: "", error: new DictationError("unavailable", { cause }) });
    }
  };

  const { onChangeText, onSelectionChange } = props;
  const handleChangeText = (text: string) => {
    if (snapshot.state === "error") show(IDLE);
    onChangeText?.(text);
  };
  const handleSelectionChange: typeof onSelectionChange = (event) => {
    onSelectionChange?.(event);
    const last = inserted.current;
    const caret = editor.current?.getSelection();
    if (!last || !caret || (caret.start === last.caret && caret.end === last.caret)) return;
    // Putting words in moves the caret too, and a phone may take it by way of
    // either end or where it was. Any other place is the person's.
    const echo = caret.start === caret.end && [0, last.before, last.text.length].includes(caret.start);
    if (!echo || Date.now() - last.at >= CARET_SETTLES_MS) inserted.current = null;
  };

  const { state, interim, error } = snapshot;
  const showButton = offered && usable;
  const listening = state === "listening";
  const busy = state === "starting" || state === "transcribing";
  const button = (target?: { hitSlop: Insets; style: ViewStyle }) => (
    <Pressable
      key="dictation"
      onPress={() => void press()}
      disabled={state === "transcribing"}
      accessibilityRole="button"
      accessibilityLabel={listening || state === "starting" ? copy("dictation.stop", "Stop dictating") : copy("dictation.start", "Dictate")}
      aria-busy={busy}
      accessibilityState={{ selected: listening, disabled: state === "transcribing" }}
      hitSlop={target?.hitSlop}
      style={[styles.button, target?.style]}
      testID="dictation-button"
    >
      <View style={[styles.glyph, listening && { backgroundColor: theme.colors.destructive }]}>
        {busy ? (
          <ActivityIndicator size="small" color={theme.colors.textDim} />
        ) : (
          <Icon name="mic" size={spacing.iconSm} color={listening ? "destructiveForeground" : "textDim"} decorative />
        )}
      </View>
      {/* To the field's edge on one side; on the other, over its padding or up to the next button. */}
      <WebHitTarget
        insets={{
          top: verticalSlopFor(spacing.minTarget),
          bottom: verticalSlopFor(spacing.minTarget),
          left: props.rightElement || props.clearable ? spacing.xxs : spacing.sm + spacing.xs,
          right: spacing.sm,
        }}
      />
    </Pressable>
  );
  const line = error
    ? errorText(error.code)
    : listening
      ? interim || copy("dictation.listening", "Listening")
      : state === "transcribing" ? copy("dictation.transcribing", "Turning speech into text") : null;
  const Sheet = engine?.DictationConsentSheet;

  return (
    <>
      <Field
        {...props}
        editorRef={editor}
        onChangeText={handleChangeText}
        onSelectionChange={handleSelectionChange}
        action={showButton ? button : undefined}
        note={showButton && line ? (
          // The newest words stay in view: what does not fit runs off the start.
          <View style={styles.note} testID="dictation-note">
            <StyledText
              selectable={false}
              size="sm"
              numberOfLines={1}
              ellipsizeMode={error ? "tail" : "head"}
              style={[{ color: error ? theme.colors.destructive : theme.colors.textDim }, !error && styles.newest]}
            >
              {line}
            </StyledText>
          </View>
        ) : undefined}
      />
      <WebStatus>{error ? errorText(error.code) : null}</WebStatus>
      {Sheet && consent ? (
        <Sheet open={consent.open} service={consent.service} upload={consent.upload} onAnswer={consent.answer} />
      ) : null}
    </>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  button: {
    minWidth: spacing.minTarget,
    minHeight: spacing.minTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: {
    width: spacing.minTarget,
    height: spacing.minTarget,
    borderRadius: spacing.minTarget / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  note: {
    flexDirection: "row",
    justifyContent: "flex-end",
    overflow: "hidden",
    width: "100%",
  },
  newest: { flexGrow: 1, flexShrink: 0 },
});

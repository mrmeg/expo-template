import { BottomSheet } from "../../components/BottomSheet";
import { Button } from "../../components/Button";
import { StyledText } from "../../components/StyledText";
import { copy } from "../textInput/shared";
import { translateText } from "../../lib/i18n";

const t = (key: string, fallback: string, service: string) =>
  translateText(key, fallback, { service }) ?? fallback;

const keptText = (count: number) => {
  const fallback = `The app keeps the text in its operations journal for ${count} ${count === 1 ? "day" : "days"}.`;
  return translateText("dictation.consentTextKept", fallback, { count }) ?? fallback;
};

/** Asks before a voice leaves the device. Closing it any other way than "Allow" is a no. */
export function DictationConsentSheet({ open, service: name, upload, textKeptDays, onAnswer }: {
  open: boolean;
  service: string;
  /** A recording sent by the app, rather than the system's own recogniser. */
  upload: boolean;
  /** Said only when the app's server keeps the text. */
  textKeptDays?: number;
  onAnswer: (allowed: boolean) => void;
}) {
  return (
    <BottomSheet open={open} onOpenChange={(next) => !next && onAnswer(false)}>
      <BottomSheet.Content>
        <BottomSheet.Header>
          <StyledText size="lg" fontWeight="semibold" accessibilityRole="header">
            {t("dictation.consentTitle", `Send your voice to ${name}?`, name)}
          </StyledText>
        </BottomSheet.Header>
        <BottomSheet.Body>
          <StyledText>
            {upload
              ? t("dictation.consentUpload", `This device can't turn speech into text by itself. What you say is recorded, for a minute at most, and sent to ${name}, which sends back the text.`, name)
              : t("dictation.consentService", `This device can't turn speech into text by itself. While you dictate, what you say is sent to ${name}, which sends back the text.`, name)}
            {textKeptDays ? ` ${keptText(textKeptDays)}` : null}
          </StyledText>
        </BottomSheet.Body>
        <BottomSheet.Footer>
          <Button fullWidth text={copy("dictation.allow", "Allow")} onPress={() => onAnswer(true)} testID="dictation-allow" />
          <Button fullWidth preset="ghost" text={copy("dictation.notNow", "Not now")} onPress={() => onAnswer(false)} testID="dictation-decline" />
        </BottomSheet.Footer>
      </BottomSheet.Content>
    </BottomSheet>
  );
}

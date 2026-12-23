/**
 * react-i18next for web, over `./i18next`. See that file for what is supported and
 * when this is in use. Only `useTranslation` and `initReactI18next` exist: `Trans`
 * and `withTranslation` throw when used, rather than render nothing.
 */
import { useCallback, useSyncExternalStore } from "react";

import i18n from "./i18next";

export const initReactI18next = { type: "3rdParty", init: () => {} };

const subscribe = (onChange: () => void) => {
  i18n.on("languageChanged", onChange);
  return () => i18n.off("languageChanged", onChange);
};
const getLanguage = () => i18n.language;

export function useTranslation(_namespace?: string | string[], options?: { keyPrefix?: string; lng?: string }) {
  const language = useSyncExternalStore(subscribe, getLanguage, getLanguage);
  const keyPrefix = options?.keyPrefix;
  const fixedLanguage = options?.lng;

  // Changes with the language, so a memoized child re-renders with the new strings.
  const t = useCallback(
    (key: string | string[], defaultOrOptions?: unknown, maybeOptions?: Record<string, unknown>) => {
      const prefixed = keyPrefix
        ? (Array.isArray(key) ? key : [key]).map((part) => `${keyPrefix}.${part}`)
        : key;
      return i18n.getFixedT(fixedLanguage)(prefixed, defaultOrOptions, maybeOptions);
    },
    // `language` is not read, and is the reason this must change.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see the line above
    [language, keyPrefix, fixedLanguage],
  );

  const ready = i18n.isInitialized;
  return Object.assign([t, i18n, ready] as const, { t, i18n, ready });
}

function notOnWeb(name: string): never {
  throw new Error(`${name} is not in the web build (client/features/i18n/lite). Use \`t()\`, or see metro/resolverRules.js.`);
}

export const Trans = () => notOnWeb("Trans");
export const withTranslation = () => notOnWeb("withTranslation");

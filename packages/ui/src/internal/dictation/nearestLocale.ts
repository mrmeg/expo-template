/** Regions a language is most widely recognised in, where its own code is not one. */
const REGION: Readonly<Record<string, string>> = {
  ar: "SA", cs: "CZ", da: "DK", el: "GR", en: "US", he: "IL", hi: "IN", ja: "JP", ko: "KR", nb: "NO", pt: "BR", sv: "SE", uk: "UA", vi: "VN", zh: "CN",
};

const parts = (tag: string) => {
  const [language = "", ...rest] = tag.replace(/_/g, "-").split("-");
  const script = rest.find((part) => part.length === 4)?.toLowerCase();
  const region = rest.find((part) => part.length === 2 || /^\d{3}$/.test(part))?.toUpperCase();
  return { language: language.toLowerCase(), region: region ?? (script === "hant" ? "TW" : undefined) };
};

/**
 * The recogniser's own tag for what someone speaks. Phones report pairs no
 * recogniser lists, such as `en-DE` (English, in Germany) or `en-001`; English
 * is still recognised, as another region's. Undefined when the language is not there.
 */
export function nearestLocale(wanted: string, available: readonly string[]): string | undefined {
  const { language, region } = parts(wanted);
  const same = available.filter((tag) => parts(tag).language === language);
  const from = (code: string | undefined) => code && same.find((tag) => parts(tag).region === code);
  return from(region) || from(REGION[language] ?? language.toUpperCase()) || same[0];
}

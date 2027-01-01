import { nearestLocale } from "../nearestLocale";

const LISTED = ["de-AT", "de-DE", "en-GB", "en-US", "es-ES", "es-MX", "fr-CA", "fr-FR", "pt-BR", "pt-PT", "yue-CN", "zh-CN", "zh-HK", "zh-TW"];

test.each([
  ["en-GB", "en-GB"], ["en_gb", "en-GB"], ["en-001", "en-US"], ["en-DE", "en-US"], ["en", "en-US"],
  ["de-CH", "de-DE"], ["es-419", "es-ES"], ["es-MX", "es-MX"], ["pt-AO", "pt-BR"], ["fr", "fr-FR"],
  ["zh-Hans-CN", "zh-CN"], ["zh-Hant-TW", "zh-TW"], ["zh-Hant", "zh-TW"], ["zh-Hans", "zh-CN"], ["eo", undefined],
])("%s is %s", (wanted, found) => expect(nearestLocale(wanted, LISTED)).toBe(found));

test("the first of a language when none is its usual region", () => {
  expect(nearestLocale("de-DE", ["de-AT", "de-CH"])).toBe("de-AT");
  expect(nearestLocale("de-DE", [])).toBeUndefined();
});

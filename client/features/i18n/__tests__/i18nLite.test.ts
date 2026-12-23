/**
 * The small web i18next against the real package: every message in every language,
 * through the real `init`, must come out the same. A message that needs what the small
 * one leaves out fails here, before it reaches a browser.
 */
import i18next from "i18next";

import lite from "../lite/i18next";
import en from "../translations/en";
import es from "../translations/es";

type Tree = { [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[`${prefix}${key}`, value] as [string, string]] : leaves(value, `${prefix}${key}.`),
  );
}

const config = (extra: Record<string, unknown> = {}) => ({
  resources: { en: { translation: en }, es: { translation: es } },
  lng: "en",
  fallbackLng: "en",
  initAsync: false,
  interpolation: { escapeValue: false },
  ...extra,
});

const fixtures = {
  resources: {
    en: {
      translation: {
        plain: "Hello",
        named: "Hi {{name}}, {{name}}!",
        deep: "City {{user.city}}",
        spaced: "Hi {{ name }}",
        dollars: "Cost {{price}}",
        item_one: "{{count}} item",
        item_other: "{{count}} items",
        none_zero: "Nothing",
        none_one: "One",
        none_other: "{{count}} things",
        onlyBase: "Base {{count}}",
        empty: "",
        aNumber: 0,
        aBoolean: true,
        aNull: null,
        "with.dot": "Literal dotted key",
        group: { inner: "Inner", item_one: "One inner", item_other: "Many inner" },
        friend: "A friend",
        friend_male: "A boyfriend",
        friend_male_one: "One boyfriend",
        friend_male_other: "{{count}} boyfriends",
      },
    },
    es: { translation: { plain: "Hola", item_one: "{{count}} cosa", item_many: "{{count}} de cosas", item_other: "{{count}} cosas" } },
    ru: { translation: { item_one: "{{count}} яблоко", item_few: "{{count}} яблока", item_many: "{{count}} яблок", item_other: "{{count}} яблока" } },
  },
  lng: "en",
  fallbackLng: "en",
  initAsync: false,
  interpolation: { escapeValue: false },
};

describe("every real message", () => {
  const real = i18next.createInstance();

  beforeAll(() => {
    void real.init(config());
    void lite.init(config());
  });

  const samples = { count: 3, email: "a@b.co", provider: "Apple", scheme: "Dark", shown: 2, title: "Buy", percent: 5, name: "x" };

  it.each(["en", "es"] as const)("matches in %s", async (language) => {
    await real.changeLanguage(language);
    await lite.changeLanguage(language);
    const keys = leaves((language === "en" ? en : es) as unknown as Tree);
    expect(keys.length).toBeGreaterThan(20);
    for (const [key] of keys) {
      expect(lite.t(key)).toBe(real.t(key));
      expect(lite.t(key, samples)).toBe(real.t(key, samples));
      expect(lite.t(key, { ...samples, count: 1 })).toBe(real.t(key, { ...samples, count: 1 }));
    }
  });

  it.each([["en", en], ["es", es]] as const)("uses nothing the small one leaves out, in %s", (_language, messages) => {
    for (const [key, message] of leaves(messages as unknown as Tree)) {
      expect(`${key}: ${/\$t\(/.test(message)}`).toBe(`${key}: false`);
      expect(`${key}: ${/\{\{[^}]*,[^}]*\}\}/.test(message)}`).toBe(`${key}: false`);
      expect(`${key}: ${/\{\{-/.test(message)}`).toBe(`${key}: false`);
    }
  });
});

describe("features", () => {
  const real = i18next.createInstance();

  beforeAll(() => {
    void real.init(fixtures);
    void lite.init(fixtures);
  });

  const cases: [string, string | string[], Record<string, unknown>?][] = ([
    ["plain", "plain"],
    ["interpolation", "named", { name: "Ana" }],
    ["nested variable", "deep", { user: { city: "Lima" } }],
    ["spaces in a variable", "spaced", { name: "Ana" }],
    ["a value with $", "dollars", { price: "$1 $& $$" }],
    ["a missing variable", "named"],
    ["a null variable", "named", { name: null }],
    ["a number", "named", { name: 0 }],
    ["a missing key", "nope.nothing"],
    ["a missing key with a default", "nope", { defaultValue: "Fallback {{a}}", a: 1 }],
    ["a present key with a default", "plain", { defaultValue: "Unused" }],
    ["plural one", "item", { count: 1 }],
    ["plural other", "item", { count: 2 }],
    ["plural zero in English", "item", { count: 0 }],
    ["a _zero form", "none", { count: 0 }],
    ["a _zero form at one", "none", { count: 1 }],
    ["count with no plural forms", "onlyBase", { count: 4 }],
    ["a string count", "item", { count: "2" }],
    ["an empty message", "empty"],
    ["a literal dotted key", "with.dot"],
    ["a nested key", "group.inner"],
    ["a nested plural", "group.item", { count: 5 }],
    ["an object key", "group"],
    ["a key list", ["nope", "plain"]],
    ["a key list with none", ["nope", "nada"]],
    ["context", "friend", { context: "male" }],
    ["an unknown context", "friend", { context: "other" }],
    ["context with plural", "friend", { context: "male", count: 2 }],
    ["the namespace prefix", "translation:plain"],
    ["another namespace", "other:plain"],
    ["a variable that is not passed", "named", { other: 1 }],
    ["a variable passed as undefined", "named", { name: undefined }],
    ["an empty variable", "named", { name: "" }],
    ["false as a variable", "named", { name: false }],
    ["a number message", "aNumber"],
    ["a boolean message", "aBoolean"],
    ["a null message", "aNull"],
    // `it.each` would hand a shorter row Jest's `done` as its options.
  ] as [string, string | string[], Record<string, unknown>?][]).map(([name, key, options]) => [name, key, options]);

  it.each(cases)("%s", (_name, key, options) => {
    expect(lite.t(key, options)).toBe(real.t(key as string, options as never));
  });

  it("t(key, defaultValue, options) as the kit calls it", () => {
    expect(lite.t("nope", "Retry {{name}}", { name: "a" })).toBe(real.t("nope", "Retry {{name}}", { name: "a" }));
    expect(lite.t("plain", "Unused")).toBe(real.t("plain", "Unused"));
  });

  it.each([
    ["es", 1],
    ["es", 2],
    ["es", 1000000],
    ["ru", 1],
    ["ru", 3],
    ["ru", 5],
    ["ru", 21],
    ["es-MX", 2],
  ] as [string, number][])("plural rules in %s at %i", async (language, count) => {
    await real.changeLanguage(language);
    await lite.changeLanguage(language);
    expect(lite.t("item", { count })).toBe(real.t("item", { count }));
    expect(lite.t("plain")).toBe(real.t("plain"));
    await real.changeLanguage("en");
    await lite.changeLanguage("en");
  });

  it("falls back to English for a key or a language it lacks", async () => {
    await real.changeLanguage("es");
    await lite.changeLanguage("es");
    expect(lite.t("named", { name: "A" })).toBe(real.t("named", { name: "A" }));
    await real.changeLanguage("fr");
    await lite.changeLanguage("fr");
    expect(lite.t("plain")).toBe(real.t("plain"));
    expect(lite.language).toBe(real.language);
    await real.changeLanguage("en");
    await lite.changeLanguage("en");
  });

  it("reports and adds resource bundles alike", async () => {
    for (const instance of [real, lite]) {
      expect(instance.hasResourceBundle("de", "translation")).toBe(false);
      instance.addResourceBundle("de", "translation", { plain: "Hallo" });
      expect(instance.hasResourceBundle("de", "translation")).toBe(true);
      await instance.changeLanguage("de");
      expect(instance.t("plain")).toBe("Hallo");
      await instance.changeLanguage("en");
    }
  });

  it("tells languageChanged listeners", async () => {
    const seen: string[] = [];
    const listener = (language: string) => seen.push(language);
    lite.on("languageChanged", listener);
    await lite.changeLanguage("es");
    lite.off("languageChanged", listener);
    await lite.changeLanguage("en");
    expect(seen).toEqual(["es"]);
  });

  it("escapes unless told not to, as the real one does", () => {
    const realEscaping = i18next.createInstance();
    const liteEscaping = new (lite.constructor as new () => typeof lite)();
    const options = { ...fixtures, interpolation: {} };
    void realEscaping.init(options);
    void liteEscaping.init(options);
    const value = `<b>&"'/</b>`;
    expect(liteEscaping.t("named", { name: value })).toBe(realEscaping.t("named", { name: value }));
  });
});

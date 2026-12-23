/**
 * i18next for web, at about a twentieth of the size: what this template's messages
 * use and nothing else. `metro/resolverRules.js` resolves `i18next` here in every web
 * bundle, so server and browser agree and dev matches production. Native and Jest
 * keep the real package, and `__tests__/i18nLite.test.ts` runs both over every message.
 *
 * Supported: one namespace, dotted keys, `{{name}}` and `{{a.b}}` interpolation,
 * `count` plurals through `Intl.PluralRules`, `context`, `defaultValue`, key lists,
 * fallback languages, and region tags falling back to their language. A message that
 * needs more (`$t()` nesting, `{{x, format}}`, `<Trans>`) needs the real package: the
 * test above fails on such a message, and `resolverRules.js` is the one place to
 * turn this off.
 */

type Resources = Record<string, unknown>;
type Options = Record<string, unknown> & {
  count?: number;
  context?: string;
  defaultValue?: unknown;
  lng?: string;
};
type Listener = (language: string) => void;

const NAMESPACE = "translation";

function lookup(resources: Resources | undefined, key: string): unknown {
  if (!resources) return undefined;
  if (Object.hasOwn(resources, key)) return resources[key];
  let current: unknown = resources;
  for (const part of key.split(".")) {
    if (!current || typeof current !== "object" || !Object.hasOwn(current, part)) return undefined;
    current = (current as Resources)[part];
  }
  return current;
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Whether a dotted path exists, even holding `undefined`. */
function hasPath(data: Resources, name: string): boolean {
  let current: unknown = data;
  for (const part of name.split(".")) {
    if (!current || typeof current !== "object" || !(part in current)) return false;
    current = (current as Resources)[part];
  }
  return true;
}

class I18nLite {
  isInitialized = false;
  language = "";
  languages: string[] = [];
  resolvedLanguage: string | undefined;
  options: Record<string, unknown> = {};

  private resources: Record<string, Resources> = {};
  private fallbacks: string[] = [];
  private escape = true;
  private plugins: { type?: string; init?: (instance: I18nLite) => void }[] = [];
  private listeners = new Map<string, Set<Listener>>();

  // `t` is handed around unbound, as in the real package.
  //
  // Its edges follow the real package, and `__tests__/i18nLite.test.ts` holds them: an
  // empty message or an object gives the key, a number or boolean comes back as it is,
  // and `other:key` is a namespace this build does not have, so it gives `key`.
  t = (keys: string | string[], defaultOrOptions?: unknown, maybeOptions?: Options): string => {
    const options: Options =
      typeof defaultOrOptions === "string"
        ? { ...maybeOptions, defaultValue: defaultOrOptions }
        : ((defaultOrOptions ?? {}) as Options);
    const keyList = Array.isArray(keys) ? keys : [keys];
    const languages = options.lng ? this.chain(options.lng) : this.languages;

    let last = "";
    for (const rawKey of keyList) {
      const separator = rawKey.indexOf(":");
      const namespace = separator === -1 ? NAMESPACE : rawKey.slice(0, separator);
      const key = separator === -1 ? rawKey : rawKey.slice(separator + 1);
      last = key;
      if (namespace !== NAMESPACE) continue;
      for (const language of languages) {
        for (const candidate of this.candidates(key, language, options)) {
          const value = lookup(this.resources[language], candidate);
          if (value === undefined || value === null || value === "" || typeof value === "object") continue;
          return typeof value === "string" ? this.interpolate(value, options) : (value as string);
        }
      }
    }

    if (options.defaultValue !== undefined) return this.interpolate(String(options.defaultValue), options);
    return last;
  };

  use(plugin: { type?: string; init?: (instance: I18nLite) => void }) {
    this.plugins.push(plugin);
    return this;
  }

  init(options: Record<string, any> = {}, callback?: (error: unknown, t: I18nLite["t"]) => void) {
    this.options = options;
    this.resources = {};
    for (const [language, namespaces] of Object.entries((options.resources ?? {}) as Record<string, Record<string, Resources>>)) {
      this.resources[language] = namespaces[NAMESPACE] ?? {};
    }
    const fallback = options.fallbackLng ?? [];
    this.fallbacks = Array.isArray(fallback) ? fallback : [fallback];
    this.escape = options.interpolation?.escapeValue !== false;
    this.setLanguage(options.lng ?? this.fallbacks[0] ?? "en");
    this.isInitialized = true;
    for (const plugin of this.plugins) plugin.init?.(this);
    callback?.(null, this.t);
    return Promise.resolve(this.t);
  }

  changeLanguage(language: string, callback?: (error: unknown, t: I18nLite["t"]) => void) {
    this.setLanguage(language);
    for (const listener of [...(this.listeners.get("languageChanged") ?? [])]) listener(language);
    callback?.(null, this.t);
    return Promise.resolve(this.t);
  }

  hasResourceBundle(language: string, namespace: string) {
    return namespace === NAMESPACE && this.resources[language] !== undefined;
  }

  getResourceBundle(language: string, namespace: string) {
    return namespace === NAMESPACE ? this.resources[language] : undefined;
  }

  addResourceBundle(language: string, namespace: string, bundle: Resources) {
    if (namespace === NAMESPACE) this.resources[language] = bundle;
    return this;
  }

  exists(key: string, options: Options = {}) {
    const languages = options.lng ? this.chain(options.lng) : this.languages;
    return languages.some((language) =>
      this.candidates(key, language, options).some((candidate) => lookup(this.resources[language], candidate) != null),
    );
  }

  getFixedT(language?: string | null) {
    if (!language) return this.t;
    return (keys: string | string[], defaultOrOptions?: unknown, maybeOptions?: Options) => {
      const options =
        typeof defaultOrOptions === "string"
          ? { ...maybeOptions, defaultValue: defaultOrOptions }
          : ((defaultOrOptions ?? {}) as Options);
      return this.t(keys, { ...options, lng: language });
    };
  }

  on(event: string, listener: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)?.add(listener);
    return this;
  }

  off(event: string, listener?: Listener) {
    if (listener) this.listeners.get(event)?.delete(listener);
    else this.listeners.delete(event);
    return this;
  }

  private setLanguage(language: string) {
    this.language = language;
    this.languages = this.chain(language);
    this.resolvedLanguage = this.languages.find((candidate) => this.resources[candidate] !== undefined);
  }

  /** `es-MX`, then `es`, then the fallbacks. */
  private chain(language: string) {
    const tags = [language];
    if (language.includes("-")) tags.push(language.split("-")[0]);
    return [...new Set([...tags, ...this.fallbacks])];
  }

  /** Most specific first: context and plural, plural, context, the bare key. */
  private candidates(key: string, language: string, options: Options) {
    const bases = options.context ? [`${key}_${options.context}`, key] : [key];
    if (typeof options.count !== "number") return bases;
    const category = new Intl.PluralRules(language).select(options.count);
    return bases.flatMap((base) => [
      ...(options.count === 0 ? [`${base}_zero`] : []),
      `${base}_${category}`,
      base,
    ]);
  }

  private interpolate(message: string, options: Options) {
    return message.replace(/\{\{(.+?)\}\}/g, (match, rawName: string) => {
      const name = rawName.trim();
      // Absent stays as written; present but empty renders as nothing.
      if (!hasPath(options as Resources, name)) return match;
      const value = lookup(options as Resources, name);
      if (value === undefined || value === null) return "";
      const text = String(value);
      return this.escape ? text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]) : text;
    });
  }
}

const i18n = new I18nLite();

export type { I18nLite };
export default i18n;

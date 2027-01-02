export type DictationEngine = typeof import("./dictationEngine");

/** Its own file, so that Jest, which cannot run `import()`, can replace it. */
export const loadDictationEngine = (): Promise<DictationEngine> => import("./dictationEngine");

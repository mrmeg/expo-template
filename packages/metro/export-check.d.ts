/** Types for `@mrmeg/expo-metro/export-check`. */

export interface ExportCheck {
  /** What the app loses when this is missing. Unique within its platform. */
  name: string;
  /**
   * Text from a string literal in the module that must ship: at least 8
   * characters of plain ASCII, no quotes or backslashes, not a bare identifier.
   */
  marker: string;
  /** What to do when it is missing, printed instead of the general advice. */
  fix?: string;
}

/** Checks by export platform: `web`, `ios`, `android`. */
export type ExportChecks = Record<string, ExportCheck[]>;

export interface ExportCheckResult extends ExportCheck {
  platform: string;
  /** Client bundles holding the marker, relative to `exportDir`. Empty means it is missing. */
  files: string[];
}

export interface CheckExportOptions {
  /** The folder `expo export --output-dir` wrote. */
  exportDir: string;
  checks: ExportChecks;
  /** Run only these platforms' checks. Default: every platform in `checks`. */
  platforms?: string[];
}

/**
 * Looks for each marker in its platform's client JavaScript. `ok` is false when
 * one is missing. Throws when it cannot tell: no JavaScript in the folder, an
 * empty or invalid check list, or a file it cannot read.
 */
export function checkExport(options: CheckExportOptions): { ok: boolean; results: ExportCheckResult[] };

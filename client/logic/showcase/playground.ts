/**
 * Framework-free control builders and JSX code printer for component
 * playgrounds, shared by Expo (`client/showcase/playground.tsx`), NitroUI,
 * and Web (`web-app/src/features/gallery/Playground.tsx`).
 */

export interface ChoiceControl<T extends string = string> {
  kind: "choice";
  label: string;
  options: readonly T[];
  initial: T;
}

export interface ToggleControl {
  kind: "toggle";
  label: string;
  initial: boolean;
}

export interface TextControl {
  kind: "text";
  label: string;
  initial: string;
}

export interface NumberControl {
  kind: "number";
  label: string;
  min: number;
  max: number;
  step: number;
  initial: number;
}

export type Control = ChoiceControl | ToggleControl | TextControl | NumberControl;

/** One of a fixed set, e.g. a preset or a size. The first option is the start value unless one is given. */
export function choice<const T extends readonly string[]>(
  label: string,
  options: T,
  initial: T[number] = options[0],
): ChoiceControl<T[number]> {
  return { kind: "choice", label, options, initial };
}

/** A boolean prop. */
export function toggle(label: string, initial = false): ToggleControl {
  return { kind: "toggle", label, initial };
}

/** A string prop the reader can retype, e.g. a label. */
export function text(label: string, initial: string): TextControl {
  return { kind: "text", label, initial };
}

/** A number in a range. */
export function number(
  label: string,
  range: { min: number; max: number; step?: number },
  initial: number,
): NumberControl {
  return { kind: "number", label, min: range.min, max: range.max, step: range.step ?? 1, initial };
}

type ControlValue<C> = C extends ChoiceControl<infer T>
  ? T
  : C extends ToggleControl
    ? boolean
    : C extends TextControl
      ? string
      : C extends NumberControl
        ? number
        : never;

export type ControlValues<C extends Record<string, Control>> = { [K in keyof C]: ControlValue<C[K]> };

export interface PlaygroundSpec<
  C extends Record<string, Control> = Record<string, Control>,
  Element = unknown,
> {
  controls: C;
  /** The live instance for these control values. */
  render: (values: ControlValues<C>) => Element;
  /** The code that produces what `render` draws. Copied verbatim. */
  code: (values: ControlValues<C>) => string;
  /**
   * `center` (default) sits the instance in the middle of the stage at its own
   * size. `fill` gives it the stage's width, for fields, bars and rows.
   */
  layout?: "center" | "fill";
}

/** A playground whose values are untyped, as the screen holds it. */
export type AnyPlayground<Element = unknown> = PlaygroundSpec<Record<string, Control>, Element>;

/**
 * Declares a playground. The generic ties `render` and `code` to the controls;
 * the cast erases it so every spec fits one registry type.
 */
export function definePlayground<const C extends Record<string, Control>, Element = unknown>(
  spec: PlaygroundSpec<C, Element>,
): AnyPlayground<Element> {
  return spec as unknown as AnyPlayground<Element>;
}

/** The start values of a set of controls. */
export function initialValues(controls: Record<string, Control>): Record<string, string | number | boolean> {
  return Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.initial]));
}

// ---------------------------------------------------------------------------
// Code printing
// ---------------------------------------------------------------------------

type PropValue = string | number | boolean | undefined | null;

/** A value printed as written, e.g. `raw("handleSave")` -> `onPress={handleSave}`. */
export interface RawCode {
  raw: string;
}

export const raw = (code: string): RawCode => ({ raw: code });

export interface JsxOptions {
  /** Values a prop has when left out. A prop at its default is not printed. */
  defaults?: Record<string, PropValue>;
  /** Printed between the tags, already indented relative to the tag. */
  children?: string;
}

/**
 * Past this an element breaks to one prop per line. Short on purpose: a phone
 * shows about 42 characters of code, and a line that wraps there splits in the
 * middle of a prop.
 */
const LINE_WIDTH = 40;

function printProp(name: string, value: PropValue | RawCode): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "object") return `${name}={${value.raw}}`;
  if (typeof value === "string") return `${name}=${JSON.stringify(value)}`;
  if (typeof value === "number") return `${name}={${value}}`;
  return value ? name : `${name}={false}`;
}

/**
 * One JSX element as source text. Props at their default are left out, so the
 * snippet is what a person would write: `<Button text="Save" />`, not every
 * prop the playground can change.
 */
export function jsx(tag: string, props: Record<string, PropValue | RawCode>, options: JsxOptions = {}): string {
  const { defaults = {}, children } = options;
  const printed = Object.entries(props)
    .filter(([name, value]) => typeof value === "object" || value !== defaults[name])
    .map(([name, value]) => printProp(name, value))
    .filter((part): part is string => part !== null);

  const oneLine = [tag, ...printed].join(" ");
  const fits = oneLine.length <= LINE_WIDTH;
  const open = fits ? `<${oneLine}` : `<${tag}\n${printed.map((part) => `  ${part}`).join("\n")}\n`;

  if (children === undefined) return fits ? `${open} />` : `${open}/>`;
  const body = children.split("\n").map((line) => (line ? `  ${line}` : line)).join("\n");
  return `${open}>\n${body}\n</${tag}>`;
}

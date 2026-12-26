# Design system sync

`@mrmeg/expo-ui` is also published as a Claude design system: an artifact of the
Design System type, titled "@mrmeg/expo-ui · System", that holds the tokens, a
brand book, and a card, a README and types for every component. Agents designing
for an app read it instead of the source. It is re-synced from `packages/ui`
after a kit change, and this page is how.

The artifact's link is in the maintainer's notes, not in this repo. A fork that
wants its own system creates one from the Design System type and syncs it the
same way.

## The one command

```bash
bun run design-system:build -- --out <dir> --live <read-back>
```

writes, under `<dir>/project/`, the files the code determines, at the paths the
artifact stores them:

| File | What it is |
|------|------------|
| `components/bundle.js` | Every component as one script that assigns `window.ExpoUI`, built from `packages/ui/src` for web. The cards mount from it |
| `components/index.d.ts` | The components' types, one section each, emitted by `tsc`; then Glass with its materials, the looks, and contrast |
| `tokens.json` | The artifact's own file with `meta` (`ref`, `version`, `components`, `synced`) restamped. Only with `--live` |

It publishes nothing and never contacts the artifact. `--live` names a folder
the artifact's files were read back into, the one that holds `project/`. Without
it the command builds the bundle and the types and compares nothing.

```text
design-system:build: dev@40b097cd, @mrmeg/expo-ui 0.47.0
  components/bundle.js   802611 bytes, 338 exports, has </script false, has <!-- false
  components/index.d.ts  152340 bytes, 41 sections
  tokens.json            160 color values checked against the bundle, 0 differ, 2 not in the bundle's colors (glass-border, glass-highlight)
written under out/project

against the artifact as read back to live:
  components/bundle.js   identical
  components/index.d.ts  identical
  tokens.json            identical
```

It exits 1, with the files still written, when the bundle holds a literal
`</script` or `<!--` (the page inlines it in a script tag), is over 6 MB, lacks a
component `components.json` names, or when `tokens.json` gives a color the
bundle does not.

`--ref <branch@sha>` and `--synced <date>` set what the files record. They
default to the current branch and commit and to today, so run the build from a
clean checkout of the commit being synced. The build is deterministic: at
`dev@40b097cd` it reproduced the three published files byte for byte.

### The email cards

```bash
bun run design-system:email -- --out <dir> --live <read-back>
```

writes a `preview.html` and a `README.md` for each default template of
`@mrmeg/email`, under the same `<dir>/project/components/`, and names the files
that differ from the read-back. The card is the HTML the package renders for its
sample brand, with its dark colors moved from the reader's system to the page's
switch. The words the package does not hold (what a template is for, what the app
supplies) are in
[`scripts/design-system/emailCards.ts`](../scripts/design-system/emailCards.ts);
a new template needs an entry there, and the command stops without one. The
section's own page, `email.md`, is still written by hand.

## A sync, step by step

1. **Read the artifact back** into a folder, with the Artifact tool's file
   listing and file read: at least `project/tokens.json`,
   `project/components/bundle.js` and `project/components/index.d.ts`. For the
   preview check add each `project/components/<Name>/preview.html`,
   `project/components/lib/react.js` and `react-dom.js`, and
   `project/fonts/allo-sharp-latin.woff2`. Read the type's own `SKILL.md` and
   `artifact-type/reference/from-code.md` too: they set the file shapes and the
   order of a publish, and they change with the type.
2. **Build** with the command above. The second block of its output is the
   sync's to-do list: the exports the bundle gained or lost, the components
   whose types changed (each probably needs a README line and maybe a new
   variant in its card), and every color where `tokens.json` is behind the code.
3. **Write what is by hand** (next section) into the same output folder.
4. **Look at the cards** before anything is published (the section after).
5. **Publish** the changed files to the artifact. This is a separate step, by
   whoever was asked to publish, with the Artifact tool and the type's rules:
   read each file again just before sending it, send only what changed, and
   set `lastChange`. No script here does it.

## Still by hand

| File | Why |
|------|-----|
| `tokens.json` values, aliases and `usage` notes | A semantic color aliases a palette entry and every token says where it is used; the code holds neither. The build checks the colors, in all four themes, and the palette. It does not check type, spacing, radius, shadow, icon size or interaction tokens: read `constants/spacing.ts`, `fonts.ts`, `interaction.ts` and `useTheme.ts` when those change |
| `components/<Name>/preview.html` | The card. Each is the compiled output of a `previews.jsx` that no longer exists, so a card is edited in place: plain `React.createElement` calls on `window.ExpoUI`, with the card's height in the `@dsCard` comment on line 1 |
| `components/<Name>/README.md` | When to use the component, its props, what changed in which release |
| `README.md`, `words.md`, `email.md` | The brand book. `README.md` also says which commit and release the system follows |
| The `Cover` card | Not drawn from the bundle |
| `lastChange` in `design-system.json` | `by`, `at`, `via` ("GitHub · owner/repo@sha") and a note of at most 280 characters on what the sync changed. Change nothing else in that file |

A new component: add its name to
[`scripts/design-system/components.json`](../scripts/design-system/components.json)
(the list is the bundle's header, the sections of the types and `meta.components`),
then write its `preview.html` and `README.md`.

## Check a build without publishing

```bash
bun run design-system:preview -- --from <read-back> --out shots/old
bun run design-system:preview -- --from <read-back> --out shots/new --bundle <dir>/project/components/bundle.js
```

The Design System page gives each `preview.html` a document that already holds
React, the bundle and the theme's CSS variables. The command writes that
document around every card (`lib/react.js`, `lib/react-dom.js`, the bundle, then
`ExpoUI.getThemeCssVariables()` in a `<style>`), once per theme (light, dark and
the two accessible ones), and screenshots each page with headless Chrome into
`<Name>-<theme>.png`. Chrome runs with `--force-prefers-reduced-motion`; without
it the kit's entrance animations never finish and cards come out half drawn.

- Run it once with the published bundle and once with the new one, then compare
  the two folders. An unchanged card usually gives the same PNG file, so
  `diff -rq shots/old shots/new` names the ones to open.
- To check edited cards, copy the read-back, put the new `preview.html` files
  and the new bundle in the copy, and pass it as `--from`.
- `--only Button,Dialog` and `--themes light,dark` keep a run short: each
  screenshot is one Chrome launch.
- A card that throws shows the error in red, so look at the images; the command
  only fails when Chrome writes no file.
- Cards are drawn as they load. An overlay's card shows its trigger, not the
  open overlay.
- Chrome is `$CHROME_PATH`, else the macOS app. `--pages-only` writes the pages
  and takes no screenshots.

## How the bundle is built

[`scripts/design-system/`](../scripts/design-system) holds the producer:
`build.mjs` and `preview.mjs` are the two commands, `entry.js` is the bundle's
browser entry, and `bundle.mjs`, `types.mjs` and `tokens.mjs` each build or check
one file. Three things in it are deliberate:

- **The entry goes to esbuild on stdin.** As a file in this repo it falls under
  the root `tsconfig.json`, whose `strict` makes esbuild open the output with
  `"use strict"`, and that runs every bundled dependency in strict mode. The
  build fails if the bundle ever opens that way.
- **`@ui/` and `@client/` in the entry are resolved by the build's plugin**, not
  written as relative paths. A path a plugin returns skips esbuild's package
  lookup, which is how the published bundle has always compiled those three
  modules.
- **`esbuild` is pinned to an exact version.** Its minifier decides the bytes,
  and "identical" against the read-back is only a useful answer while the same
  esbuild builds both. Bump it on purpose, and expect the next build to differ
  from the published bundle everywhere.

The page loads React itself, so `react`, `react-dom` and the JSX runtime resolve
to `window.React` and `window.ReactDOM`, and `expo-haptics` to a stub.

`scripts/__tests__/designSystem.test.ts` runs the real build, so a kit change
that breaks it (a renamed declaration the Contrast section excerpts, an import
esbuild cannot resolve for web) fails in the PR that makes it.

Not to be confused with `scripts/build-design-system-manifest.mjs`, which writes
`dist/design-system.json` into the npm package for the lint plugin.

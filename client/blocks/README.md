# Blocks

The middle tier of the template's three scales:

| Scale | Lives in | Is a |
|-------|----------|------|
| Component | `packages/ui/src/components/` | primitive (`Button`, `Card`, `Accordion`) |
| **Block** | **`client/blocks/<id>/`** | **composed section of a screen** |
| Screen template | `client/templates/<id>/` | full screen with routing + state |

A block is one section — a hero, a stat row, an FAQ. It sizes to its content
and renders no chrome: **no `flex: 1` root, no `ScrollView`, no safe-area
insets**. The host screen owns scrolling and edge insets, so blocks stack
cleanly in any order.

Blocks are open code: copy the folder into your project and edit it. The only
imports are `react`, `react-native`, and `@mrmeg/expo-ui` (published to npm), so
a copied block has no dependency on this repo.

## Adding a block

1. `mkdir client/blocks/<id>` — kebab-case, matching `meta.id`.
2. `Block.tsx` — a props-driven component named `<Name>Block`, with a default for **every** prop so `<XBlock />` previews without configuration.
3. `meta.ts` — `export const meta: BlockEntry = { ... }` (see `types.ts`). `recipe` lists the `COMPONENTS` ids the block composes; the gallery renders it as the "built from" strip.
4. `README.md` — what it is, the files, a usage snippet. The first paragraph and the `tsx` fence under "## Use it" are what the block's gallery page (`/blocks/<id>`) shows.
5. `bun run gen` and commit `registry.generated.ts` and `client/showcase/docs.generated.ts` (`gen:blocks` and `gen:showcase` are the two generators involved).

`registry.generated.ts` is codegen — never hand-edit it. `gen:blocks:check` runs
in CI and in `bun run verify`, so a new folder without a regenerate fails before
review.

## Rules that aren't optional

- **Themed styles at module scope.** End the file with
  `const themedStyles = createThemedStyles(createStyles);` and call
  `themedStyles(theme)` in the component. Creating styles during render
  (`useMemo(() => createStyles(theme), [theme])`) misses the stylesheet snapshot
  baked into the exported HTML, so the shell paints unstyled until the client
  re-inserts the rules — see "Enable Server Output" in `docs/server-guide.md`.
- **`useDimensions()`, never `useWindowDimensions()`,** for responsive
  branching. Only the former is seeded for the export-time prerender, so only it
  makes the exported HTML shell and the client's first render agree on the
  breakpoint. Per-item widths that depend on the breakpoint go in an *inline*
  style (`style={[styles.item, { flexBasis }]}`), which always ships in the HTML.
- **One horizontal inset.** The block's container pads `spacing.screenPadding`
  and is the only horizontal inset. Don't box the content in a bordered,
  shadowed, or tinted panel — `Card` is for collection items or one tappable
  object.

The first two are asserted against every block's source in
`client/blocks/__tests__/blocks.test.tsx`.

## Launch set

| Block | Category | Built from |
|-------|----------|-----------|
| `hero` | marketing | SectionHeader, Button |
| `feature-grid` | marketing | Icon, StyledText |
| `stat-row` | data | SectionHeader, StyledText, Icon |
| `cta-banner` | marketing | StyledText, Button |
| `faq-section` | content | SectionHeader, Accordion, StyledText |
| `sign-in-form` | auth | Label, TextInput, Button, Separator, StyledText |

Screen templates still carry their own copies of these patterns.

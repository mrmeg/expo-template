# Brand System

The template's own identity, and the system every fork inherits until it
replaces it. The package (`@mrmeg/expo-ui`) ships the tokens; this document
says what they mean together and which files a fork swaps.

## Positioning

A quiet, high-contrast foundation that gets out of the way of each app's
brand. The kit should feel finished and calm on day one and disappear behind
an app's own palette on day two. Every decision below is a neutral default
with one accent, not a look a fork has to fight.

## Palette

Semantic tokens only; components never read raw palette entries. Source:
`packages/ui/src/constants/colors.ts`. Neutrals are Tailwind's neutral grey
scale (the Refined look), the accent is teal, and status colors are Tailwind's
defaults.

| Token | Light | Dark | Role |
|---|---|---|---|
| `surfaceSunken` | `#FAFAFA` | `#0A0A0A` | App chrome (tab bar, rail) |
| `background` | `#FFFFFF` | `#0A0A0A` | Content; light and dark are also the launch backgrounds in `app.config.ts` |
| `card` / `popover` | `#FFFFFF` | `#171717` | Raised surfaces: collection tiles, popovers, sheets |
| `muted` | `#F5F5F5` | `#262626` | Chips, insets, skeletons |
| `text` / `foreground` | `#0A0A0A` | `#FAFAFA` | Body text |
| `textDim` / `mutedForeground` | `#525252` | `#A4A4A4` | Secondary text |
| `primary` / `primaryForeground` | `#171717` / `#FAFAFA` | `#E5E5E5` / `#171717` | Filled controls |
| `accent` / `accentForeground` | `#14B8A6` / `#FFFFFF` | `#2DD4BF` / `#171717` | The one brand color: the selection dot and fills |
| `link` | `#0F766E` | `#5EEAD4` | Link text (Button `link`, "See all"); the accent is too light to read as text on white |
| `destructive` / `destructiveForeground` | `#DC2626` / `#FFFFFF` | `#F87171` / `#171717` | Danger |
| `success` / `warning` | `#15803D` / `#F59E0B` | `#4ADE80` / `#FBBF24` | Status. Light `warning` is a fill and tint color, 2.15:1 on white: a toast darkens its glyph to 3:1, and a status word is a `tinted` `Badge`, which does the same; other text or icons use `foreground` |
| `border` / `borderStrong` | `#E5E5E5` / `#D4D4D4` | `#262626` / `#404040` | Hairlines; strong sits on filled surfaces |
| `input` | `#8E8E8E` | `#666666` | The edge of a control (field, Select, outline Button, OTP cell, unselected Toggle or ToggleGroup item): 3:1 on `background` and `card`, where `border` stays the quiet hairline |
| `ring` | `#171717` | `#D4D4D4` | Web focus ring; the soft halo draws it at 50% and clears 3:1. A fork's lighter `ring` is drawn stronger to reach 3:1 on `background`, so give it one that is 3:1 or more when solid |

**More contrast.** A second level on top of light/dark (`standard` / `more`,
following the OS unless the user sets it) swaps a few tokens and inherits the
rest: light `accent` `#0F766E` and `warning` `#B45309`; dark changes nothing,
because its standard palette already clears the floors. An app's own overrides
win. The template's Settings screen has the "Increase contrast" switch.

Contrast is tested, not hoped for: `packages/ui/src/constants/__tests__/colors.test.ts`
holds `text` at ≥ 12:1 and `textDim`/`mutedForeground` at ≥ 7:1 on
`background`, `card`, and `popover` (≥ 6:1 on `muted`/`secondary`), and `link`
at ≥ 4.5:1 on `background`, `card`, and `popover`, in both schemes (WCAG AA asks
4.5:1 for body text and 3:1 for large text and UI parts). Dark `#A4A4A4` is the
darkest grey that keeps the 6:1 floor on `muted`. A fork that re-brands through
`setColors` should keep those floors; the
same test file is the place to pin them. A fork that overrides `background`,
`card`, or `popover` should re-check its values against the Surface Lab
(`/looks/surface-lab`), which shows the tier ladder and the specimens it has to read
on.

Rules: elevation is layered surfaces (`surfaceSunken` < `background` < `card` <
`muted`) plus a hairline `border` (see
[Shape, elevation, rhythm](#shape-elevation-rhythm)); the accent appears once
per view as the thing to look at, never as a large fill; status colors mean
status.

## Type

Two families at most.

- **Sans (everything):** Allo, sharp cut by default (Allo Sharp, roundness 0),
  weights 400/500/600/700, loaded by `useResources()` (four static files
  bundled in the package on native, one variable family on web, self-hosted in
  `app/+html.tsx`). Roundness is the dial a fork or a look turns: Allo Friendly
  (50) and Allo Round (100) are the same typeface, opt-in through a look's
  `sans` or `useResources({ sans: "allo-round", sansFonts })`. Inter is the
  opt-in classic preset (`useResources({ sans: "inter", sansFonts })`, part of
  `classicLook`). Allo covers Latin scripts only, Vietnamese included; others
  fall back to the system face. Roles (`StyledText` `semantic`): body
  15/24.75, label 14/21 medium, caption 12/18, subheading 18/27 medium, heading
  22/26.4 semibold, title 28/33.6 semibold; eyebrow 13 medium, sentence case,
  untracked, in the text color unless you pass `mutedForeground`. Sizes beyond the roles come from the `size`
  scale (`xs` 11 … `display` 34).
- **Serif (display accents):** the `serif` variant. Georgia by default; the
  package's opt-in Newsreader preset (see the package README, Typography) is
  the recommended pairing for display text and section titles.
- **Mono (data):** platform monospace via the `mono` variant, for codes, IDs
  and tabular figures.

Forks replace faces with `setFonts`, never by patching `node_modules`.

### Your own typeface

**On web, don't load a face with `expo-font`.** `useFonts` and `Font.loadAsync`
put a preload for every whole TTF in the server's HTML, drawn or not, and those
files share a phone's line with the page's scripts. Two apps on this template
sent 345 and 604 kB of fonts that way before a button worked: roughly 1.5 and 2.5
seconds too many at 1.6 Mbps. On this template, nine faces of Inter and Newsreader
made Explore respond after 7.1 s that way and after 3.5 s packed.

1. **Pack the faces.** `bun run fonts:web` (needs `uvx`) splits each TTF into a
   Latin WOFF2, 14 to 33 kB for most faces, and one with every other character,
   which a browser fetches only for a page that draws one. No character is lost;
   kerning between a letter of one file and a letter of the other is (`Tő`):

   ```bash
   bun run fonts:web --out public/fonts/brand --module client/lib/fonts/brandFonts.generated.ts \
     --preload Inter_400Regular,Inter_500Medium \
     node_modules/@expo-google-fonts/inter/{400Regular,500Medium,600SemiBold}/*.ttf
   ```

   `app/+html.tsx` serves every address, so preload only faces that most first pages
   draw: a direct visit to any page downloads them. Commit the files, the module and
   the font's license.
2. **Put the rules in the page.** In `app/+html.tsx`, put these where Allo's preload
   and rules are, and leave an empty `<style id={sansStylesheetIds.allo} />`: the kit
   looks for that id before it fetches Allo, and Allo's rules would download it, since
   the server's HTML names it (step 4). `__tests__/webFonts.guardrail.test.ts` holds
   the Allo tags; change it to yours.

   ```tsx
   {brandFontPreloads.map((href) => (
     <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="anonymous" />
   ))}
   <style>{brandFontFaceCss}</style>
   ```

3. **Keep `expo-font` for the phones.** Put the TTF map in a `.native.ts` file with
   a web twin that exports `null`, as `client/lib/fonts/newsreaderFonts.native.ts`
   does, and let nothing on web wait for a font. Register the map yourself: with
   `setFonts` faces set, `useResources` loads no sans or serif of its own, and a native
   font name that is not registered is an error.

   ```tsx
   // client/lib/fonts/brandFonts.native.ts, `useFonts` from expo-font
   export function useBrandFonts(): boolean {
     const [loaded, error] = useFonts(brandFontMap);
     return loaded || error !== null;
   }
   // client/lib/fonts/brandFonts.ts, the web twin
   export const useBrandFonts = (): boolean => true;
   ```

   In `client/features/app/RootLayout.tsx`, hold the app until both `useBrandFonts()`
   and `useResources()` are ready.
4. **Name them to the kit.** The family names are the ones `expo-font` uses, so one
   map serves every platform, with `webWeightStrategy: "family"` and, on web, a
   system stack behind each name (`'"Inter_400Regular", system-ui, sans-serif'`), or
   a late face shows in Times. Call `setFonts` at module scope, and give the same map
   as `fonts` to the looks in `client/features/app/appStyleStore.ts`: applying a look
   clears `setFonts`. The server's HTML still names the kit's own face, because the
   kit reads overrides only once the page hydrates. The text changes face then, and a
   line near its width limit can wrap differently: look at the first screen's headings
   while the page starts.

Text shows at once. By default (`font-display: optional`) a face whose file is late
stays away for that visit, so its arrival moves nothing; `--display swap` shows it late,
and the text can jump. An arrow (`→`) or a tick is outside the Latin file, so draw it as an icon on
a first screen. `bun run first-load` fails when `/` preloads more than 120 kB of fonts, and
`bun run wire-budget` when a route fetches more than that (or, for a route recorded above
it, more than its record plus 5%).

## Shape, elevation, rhythm

- **Radii** (`spacing.radius*`): 4 checkboxes, 8 controls (Button
  default, filter chips, inputs: TextInput, the Select trigger, InputOTP cells) and menu
  items and thumbnails, 14 collection tiles and dialogs, 24 hero media, full
  for pills and avatars. Sheets keep the platform's corner radius unless an app
  sets one. Forks retune Button (and other slots as the package adds them)
  through `setShape`.
- **Controls:** the drawn SegmentedControl (web, and `size="lg"`) marks the
  selection with a raised segment on the `muted` track (`background` in light,
  `borderStrong` in dark), not a teal fill; Switch's on-track is `primary`; the
  web focus ring is a soft 3px `ring` halo.
- **Elevation:** surface tiers first, then a hairline. The `subtle` shadow
  (`getShadowStyle("subtle")`, on the `default` Button and on collection tiles
  (`Card`)) is a 1px light shadow in light and nothing in dark, where the 1px
  `border` carries the edge. `elevation: "layered"` (a treatment, and part of
  `classicLook`) restores the dual-layer `subtle` shadow with the dark top
  highlight.
  Overlays (`Popover`, `Dialog`, `DropdownMenu`, `Select`, `Tooltip`) use
  `soft`, `Notification` uses `elevated`, and each draws one edge: the shadow
  in light, a `border` hairline in dark (`useOverlayEdge`). Screen content is
  flat. The Surface
  Lab (`/looks/surface-lab`) shows the tier ladder and alternate surface ramps for
  forks.
- **Rhythm:** 8-pt base (`spacing.sm` 8, `md` 16, `lg` 24, `xl` 32) with 4 and
  12 as half steps; screen gutter 16; section spacing 24; rows 10 × 16 padding;
  44-pt touch targets (48 dp on Android, `spacing.touchTarget`).
- **Layout:** flat screens. One 16-pt gutter per screen; sections break on a
  header, spacing, or a hairline, never on a bordered or shadowed panel; lists
  are full-width rows with inset hairlines (`ItemGroup`); media fills the
  column; wide screens cap and centre it. A card is one item in a collection
  or one tappable object, never a layout box.

## Tabs

An app opens on its tabs, so they are the first thing that says whether it was
made for something. `bun run init --tabs "Tools:wrench,Loans"` writes them, and
`client/features/navigation/navDestinations.ts` holds them after that.

- **Two to four**, each a noun for what the app holds: Tools, Loans, Members.
  Not a part any app has: Home, Dashboard, Activity, More. Test a label by
  putting it in another app; if it fits there just as well, find the real word.
- **No house icon.** The first tab shows something real (today's date, a count,
  the shop's logo) or only a word. A word alone is a complete tab.
- **An icon has to be the thing**, not a stand-in for "content": a wrench for
  tools works, a grid or a sparkle does not. If only some tabs have an icon
  that fits, leave it off all of them.
- **Profile and Settings are rarely a tab.** People open them once a month. The
  template links them from the end of the last tab, and from the sidebar on web.
- **The first tab leads with the app's content**, not a greeting, a row of
  numbers or shortcuts to the other tabs.

## Side by side

Before you call a screen done, put a picture of it next to the same screen in
two other apps: one that does the same job, and one made from this template.

1. Cover the names. Can you still tell which app is which?
2. Say what each of the others shows that yours does not, and whether yours
   needs it.
3. Name the one thing on your screen that could only be in this app. If there is
   none, the screen is still the template: put in something the app really has (a
   photo, a real row, its own words) before changing any styling.

## Copy and motion

- **Case:** sentence case for titles, buttons, tabs, and row labels ("Edit
  profile", "Get started"), proper nouns aside. Uppercase and tracked labels
  are not a style. The small `eyebrow` text role is sentence case and labels
  the data it names (a stat, a list group); it never sits above a title as a
  kicker.
- **Punctuation:** no em dashes in UI strings; use a period or a comma. A lone
  `"—"` stays as the placeholder for an empty value.
- **Honesty:** demos and blocks carry plain, specific copy. No invented
  testimonials, star ratings, uptime figures, or percentage deltas; sample
  data says it is sample data. A "Popular" badge needs a real recommendation
  behind it.
- **Motion:** static by default. A single reveal for a whole view is fine;
  staggered entrance per row or card is not. Motion that confirms an action
  (press, toggle, sheet) stays.

## The mark

A component frame with the wordmark's dot on its corner: a rounded-square
stroke (a component's frame) interrupted at the bottom-right by a filled accent
dot, the same dot that precedes `@mrmeg/expo-ui` in the web
rail. It reads at 29 px (one ring, one dot) and needs no text.

Masters live in `assets/brand/`; `bun run brand:assets` renders every raster
`app.config.ts` uses, and the email logos, with `rsvg-convert`
(`brew install librsvg`), byte-stable:

| Master | Raster | Slot |
|---|---|---|
| `mark.svg` | `assets/images/icon.png` 1024² | `icon`, `ios.icon.light` (dark tile, white frame, teal dot) |
| `mark-dark.svg` | `icon-dark.png` | `ios.icon.dark` (transparent tile) |
| `mark-tinted.svg` | `icon-tinted.png` | `ios.icon.tinted` (grayscale for the system tint) |
| `adaptive-foreground.svg` | `adaptive-icon.png` | Android adaptive foreground, mark at 66 % for the safe zone; background `#0A0A0A` |
| `adaptive-monochrome.svg` | `adaptive-icon-monochrome.png` | Android themed icon |
| `splash-light.svg` / `splash-dark.svg` | `splash-icon.png` / `splash-icon-dark.png` | Splash on `#FFFFFF` / `#0A0A0A` (launch colors set in `app.config.ts`, pinned by `brandAssets.test.ts`) |
| `favicon.svg` | `favicon.png` 48² | Web favicon (heavier stroke so it survives 16 px) |
| `mark.svg` / `mark-dark.svg` | `public/email/logo.png` / `logo-dark.png` 96² | Email header logo, shown at 48 px (`server/email/brand.ts`); dark is for clients that honour the dark layer |

The showcase's sample avatar `require`s `icon.png`, so it follows the mark
automatically. Sign-in shows the mark until the app has a name, then the name ([First run and sign-in](#first-run-and-sign-in)). `__tests__/brandAssets.test.ts` pins the
sizes and the config wiring.

## First run and sign-in

Both show a real piece of the product or nothing.

**First run:** `FIRST_RUN_PAGES` in `client/features/app/firstRun.tsx` (iOS and Android)
starts empty. Fill it with something the app has, such as today's list or a photo of the
place. Give it a heading that says what it is ("Free lanes today"); rows with no heading
look pasted in. Leave out a page that has nothing to show: an icon over a heading and a
gray sentence is the first screen of every generated app.

**Sign-in:** its face is one file, `client/features/auth/signInFace.tsx`, which the page,
the dialog and the sheet all read:

- `SignInLockup` is the logo or name over the form. A named app starts with its name.
- `SignInPanel` says what an account is for, beside the form or under it on a phone. A named
  app starts with none. Use a real piece of the product, or `AccountKeeps` with one to three
  things an account really keeps today. No promises, no feature list.

What the forms hold to, so that every step looks like the same page:

- One filled button per step. The first step is the email field and nothing competes with it;
  password, new account and reset are text links under it.
- Title, field, button and links share one left edge and one width. Fields and the button are
  48 tall, and a step never changes the width.
- An error stands with the field or form it is about, names the problem and says what to do.
- `openSignIn(title)` asks over the current screen, with a title in that screen's words
  ("Sign in to keep your list"): a dialog on web from 768 wide, a sheet elsewhere.

## Looks

A look bundles colors, fonts, shape, and treatments (`segmentedSelection`,
`switchTrack`, `eyebrow`, `focusRing`, `elevation`, `chrome`, `surface`) as one
named value. The package default is Refined (`refinedLook`, everything on this
page). `lumenLook` is Refined with the `chrome: "glass"` treatment, which the
app's navigation reads to draw its tab bar, top bar and headers as glass over a
soft ambient glow; it is this template's default style, chosen under Settings →
Style (`client/features/app/appStyleStore.ts`). An app with its own tabs starts on
Refined and shows no Style setting. `classicLook` is
the pre-0.35 look: Inter, zinc neutrals, teal selection, radius 10 controls,
uppercase eyebrow, offset focus ring, layered shadows. `applyLook(look)`
applies one through `setColors`, `setFonts`, `setShape`, and `setTreatments`;
`useTreatment(name)` reads a treatment. Looks is a Library section next to
Components, Blocks and Templates: `/looks` lists the style references (Refined,
Classic, Meridian, Glass, Editorial) and `/looks/<id>` applies one across the app
while the page is open, with its colors, type, shape, treatments and a copyable
snippet. The sources are `client/showcase/LooksScreen.tsx` and
`client/showcase/LookDetailScreen.tsx`. Three tools live under it, linked from
a Tools group on `/looks`: the Themed Showcase (`/looks/themed-showcase`) and
the Surface Lab (`/looks/surface-lab`) for testing your own palette, and the
Material Lab (`/looks/material-lab`) for comparing glass materials and blur.
Package details are in
[`packages/ui/README.md`](../packages/ui/README.md#looks-and-treatments).

## What a fork replaces

1. Identity: `EXPO_PUBLIC_APP_NAME`, `_SLUG`, `_SCHEME`, bundle id and package
   in `.env` (see `.env.example`).
2. Mark: edit or replace the SVGs in `assets/brand/`, keep the file names, run
   `bun run brand:assets`, commit both. Keep the dark/tinted/monochrome
   variants, since iOS and Android render them without asking.
3. Palette: `shared/config/brandTheme.ts`, which the looks, the first render and
   the server's HTML all read. `bun run init --primary "#8A3B12"` writes the main
   button, the accent and the link color for both themes, darkened or lightened
   only as far as the contrast floors above need. Add other tokens by hand and
   re-run the contrast test. Take the color from the product's own world, not
   from another app: a shop's sign, a logo, the thing it sells.
4. Type: a look's `sans`/`serif` preset, or `setFonts` with the brand's own faces:
   `expo-font` on iOS and Android, packed files on web
   ([Your own typeface](#your-own-typeface)).
5. Treatments: `setTreatments` (or a look's `treatments`) for the selection,
   switch, eyebrow, focus ring, and elevation styling.
6. Wordmark: `client/features/navigation/Wordmark.tsx` shows the app's name once
   `.env` has one. Put the logo there. Sign-in has its own, with the
   panel beside the form: `client/features/auth/signInFace.tsx`.
7. Email: the brand in `server/email/brand.ts` reads `.env`, so set
   `EXPO_PUBLIC_APP_URL` (the public https origin that serves
   `public/email/logo.png`), `SES_FROM_EMAIL`, `SUPPORT_EMAIL`,
   `EMAIL_REPLY_TO`, `EMAIL_LEGAL_NAME` and `EMAIL_POSTAL_ADDRESS`. The email
   logo comes from the mark: `bun run brand:assets` writes it with the other
   rasters. Check every template with `bun run email:preview`, then store the
   Cognito emails with `bun run auth:emails`. Colours, corners and
   fonts follow `shared/config/brandTheme.ts`, spacing the kit's scale.
8. Tabs: [Tabs](#tabs). The component gallery then moves to `/library`, which
   development builds link to and a release does not.

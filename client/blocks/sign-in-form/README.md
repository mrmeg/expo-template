# Sign-in form block

One real piece of the product, and the form that opens it: label + input pairs, a
submit button, and one outline button per social provider you pass. The two sit side
by side where both fit, the form first on a phone. Give the piece a heading that says
what it is. `visual` is required: today's list, a photo of the place, the
last thing the person made.

## Files

- `Block.tsx` — the reusable, props-driven component (`SignInFormBlock`). Copy this into your app.
- `meta.ts` — registry metadata (label, category, recipe) that drives the blocks gallery.

## Use it

```tsx
import { SignInFormBlock } from "@/client/blocks/sign-in-form/Block";

<SignInFormBlock
  visual={<LanesToday />}
  title="Sign in to book a lane"
  onSubmit={({ email, password }) => signIn(email, password)}
  onSocialPress={(providerId) => startOAuth(providerId)}
/>
```

The separator and the social buttons show only when you pass `socialProviders`.

Deliberately presentational: it owns only the two field values and hands them to `onSubmit`. For a production sign-in with validation, i18n, error states, and keyboard handling, use `client/features/auth/components/SignInForm` — this block is the layout you copy when you need the shape without the auth feature.

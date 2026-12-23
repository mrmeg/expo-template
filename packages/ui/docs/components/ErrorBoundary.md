---
components: [ErrorBoundary]
use-for: "React render error fallback"
instead-of: "Unhandled screen crashes"
---

# ErrorBoundary

Wrap a route or a feature, so one failing subtree does not blank the whole app.

- Without a `FallbackComponent` it draws "Something went wrong" with a "Try again" button that calls `resetError`. Its three strings go through `configureExpoUiI18n` (`errorBoundary.title`, `errorBoundary.description`, `errorBoundary.retry`), and a translator that throws leaves them in English. Pass your own (`ErrorFallbackProps`: `error`, `errorInfo`, `resetError`) when the way out is something else, such as going back or signing out.
- `resetError` renders the children again, so it only helps when the cause can change. If the same state would throw again, clear or refetch it before calling it.

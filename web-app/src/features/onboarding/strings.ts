/**
 * The onboarding demo's strings, under `web.onboarding.`. The three pages
 * are the Expo demo's (`app/(main)/(demos)/onboarding.tsx`), and the button
 * labels and the step label are `OnboardingFlow`'s defaults. Both live in
 * files with view imports, so the words are repeated here: see
 * `pages.ts` for what would let both apps read one list.
 */
export const strings = {
  en: {
    title: 'Onboarding',
    seoDescription: 'A three-step welcome flow with Next, Back and Skip.',
    pages: {
      components: {
        title: 'A component library',
        description: 'Buttons, forms, lists, dialogs and navigation, built on one set of design tokens, with light and dark themes.',
      },
      screens: {
        title: 'Screens to start from',
        description: 'Templates for sign-in, settings, pricing, dashboards and lists. Copy one into your app and change its content.',
      },
      wiring: {
        title: 'Auth, billing and media wired in',
        description: 'Sign-in, Stripe checkout and file uploads work once you add your keys. Without keys, each one stays off.',
      },
    },
    next: 'Next',
    back: 'Back',
    skip: 'Skip',
    done: 'Get started',
    steps: 'Steps',
    goToStep: 'Go to step {{step}} of {{count}}: {{title}}',
    position: 'Step {{step}} of {{count}}: {{title}}',
  },
  es: {
    title: 'Bienvenida',
    seoDescription: 'Una bienvenida en tres pasos con Siguiente, Atrás y Omitir.',
    pages: {
      components: {
        title: 'Una biblioteca de componentes',
        description: 'Botones, formularios, listas, diálogos y navegación, hechos sobre un solo conjunto de tokens de diseño, con temas claro y oscuro.',
      },
      screens: {
        title: 'Pantallas para empezar',
        description: 'Plantillas de inicio de sesión, ajustes, precios, paneles y listas. Copia una en tu app y cambia su contenido.',
      },
      wiring: {
        title: 'Autenticación, facturación y multimedia ya conectadas',
        description: 'El inicio de sesión, el pago con Stripe y la subida de archivos funcionan en cuanto añades tus claves. Sin claves, cada uno queda desactivado.',
      },
    },
    next: 'Siguiente',
    back: 'Atrás',
    skip: 'Omitir',
    done: 'Empezar',
    steps: 'Pasos',
    goToStep: 'Ir al paso {{step}} de {{count}}: {{title}}',
    position: 'Paso {{step}} de {{count}}: {{title}}',
  },
}

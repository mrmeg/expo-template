/**
 * Explore's web-only strings, under `web.explore.`. The page title is the
 * shell's (`web.nav.explore`). A demo's English label is the shared
 * registry's (`client/showcase/registry.ts`); `demoLabels` only translates it.
 */
export const strings = {
  en: {
    description: 'The components and demos built for the web so far.',
    seoDescription: 'Browse the component gallery and the demos built for the web.',
    searchLabel: 'Search components and demos',
    searchPlaceholder: 'Search components and demos',
    components: 'Components',
    componentsDescription: '{{built}} of {{count}} built for the web so far',
    demos: 'Demos & tools',
    results_one: '{{count}} result',
    results_other: '{{count}} results',
    noMatches: 'No matches',
    noMatchesDescription: 'No component or demo name matches "{{query}}".',
    clearSearch: 'Clear search',
    kinds: {
      component: 'Component',
      demo: 'Demo',
    },
  },
  es: {
    description: 'Los componentes y las demos que ya existen en la web.',
    seoDescription: 'Explora la galería de componentes y las demos hechas para la web.',
    searchLabel: 'Buscar componentes y demos',
    searchPlaceholder: 'Buscar componentes y demos',
    components: 'Componentes',
    componentsDescription: '{{built}} de {{count}} hechos para la web por ahora',
    demos: 'Demos y herramientas',
    results_one: '{{count}} resultado',
    results_many: '{{count}} resultados',
    results_other: '{{count}} resultados',
    noMatches: 'Sin resultados',
    noMatchesDescription: 'Ningún nombre de componente ni de demo contiene "{{query}}".',
    clearSearch: 'Borrar búsqueda',
    kinds: {
      component: 'Componente',
      demo: 'Demo',
    },
    demoLabels: {
      'server-alpha': 'Servidor alfa',
      'tasks': 'Tareas',
      'developer': 'Herramientas de desarrollo',
      'onboarding': 'Bienvenida',
    },
  },
}

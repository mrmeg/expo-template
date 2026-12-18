/**
 * The Media page's strings, under `web.media.`. The Expo screen
 * (`app/(main)/(tabs)/media.tsx`) writes its words in English in place, so
 * there are no `media.*` keys to share; these are its words where this page
 * shows the same state, and say what differs where it does not.
 */
export const strings = {
  en: {
    seoDescription: 'Upload, compress, and manage photos and videos with cloud storage.',
    loading: 'Loading media',
    notConfiguredTitle: 'Media storage not configured',
    notConfiguredDescription: 'Set the R2/S3 env vars in .env to enable uploads, listing, and signed URLs.',
    missing: 'Missing: {{names}}',
    signedOutTitle: 'Sign in to see your media',
    signedOutDescription: 'Your photos and videos are stored with your account. Sign in to upload, view, and delete them.',
    deniedTitle: 'Media access denied',
    errorTitle: 'Couldn\'t load media',
    errorDescription: 'Check your connection, then try again.',
    retry: 'Try again',
    webPendingTitle: 'Media browsing isn\'t in this web app yet',
    webPendingDescription: 'Storage is configured and answering. Listing, previews, uploads and deletes use the shared media client, which doesn\'t load in this web app yet. Use the Expo app to manage media until it does.',
  },
  es: {
    seoDescription: 'Sube, comprime y gestiona fotos y videos con almacenamiento en la nube.',
    loading: 'Cargando archivos',
    notConfiguredTitle: 'Almacenamiento de archivos sin configurar',
    notConfiguredDescription: 'Define las variables de R2/S3 en .env para activar las subidas, el listado y las URL firmadas.',
    missing: 'Faltan: {{names}}',
    signedOutTitle: 'Inicia sesión para ver tus archivos',
    signedOutDescription: 'Tus fotos y videos se guardan con tu cuenta. Inicia sesión para subirlos, verlos y eliminarlos.',
    deniedTitle: 'Acceso a los archivos denegado',
    errorTitle: 'No se pudieron cargar los archivos',
    errorDescription: 'Revisa tu conexión y vuelve a intentarlo.',
    retry: 'Reintentar',
    webPendingTitle: 'Los archivos aún no se pueden ver en esta app web',
    webPendingDescription: 'El almacenamiento está configurado y responde. El listado, las vistas previas, las subidas y el borrado usan el cliente de archivos compartido, que todavía no carga en esta app web. Mientras tanto, gestiona los archivos desde la app de Expo.',
  },
}

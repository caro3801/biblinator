import type { VitePWAOptions } from 'vite-plugin-pwa';

/** Site installable. Seuls les fichiers du site sont gardés, jamais les données (lot 2). */
export const optionsPwa = (theme: string, fond: string) =>
  ({
    registerType: 'autoUpdate',
    includeAssets: ['icone.svg', 'icone-180.png'],
    manifest: {
      name: 'Bédénator',
      short_name: 'Bédénator',
      description: 'Votre collection de BD, tome par tome.',
      lang: 'fr',
      display: 'standalone',
      start_url: '/',
      theme_color: theme,
      background_color: fond,
      icons: [
        { src: '/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icone-masque-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,woff2}'],
      // les liens d'export doivent atteindre le serveur, pas l'application
      navigateFallbackDenylist: [/^\/api\//],
    },
  }) satisfies Partial<VitePWAOptions>;

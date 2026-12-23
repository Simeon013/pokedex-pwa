/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  // Sous-chemin de déploiement (GitHub Pages : /pokedex-pwa/). Racine par défaut (Vercel, Netlify, local).
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Mise à jour proposée à l'utilisateur (bandeau « Mettre à jour »), jamais imposée en pleine navigation.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Pokédex',
        short_name: 'Pokédex',
        description: 'Pokédex complet, animé et utilisable hors ligne (projet non officiel).',
        lang: 'fr',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#0a0c16',
        background_color: '#0a0c16',
        categories: ['entertainment', 'games', 'reference'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Pokédex', url: 'pokedex' },
          { name: 'Ma collection', url: 'collection' },
          { name: 'Comparateur', url: 'compare' },
        ],
      },
      workbox: {
        // Coquille de l'application + index léger des Pokémon : disponibles hors ligne dès la première visite.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        // Module 3D masqué : inutile de le précharger.
        globIgnores: ['**/PokemonModel3D-*.js', '**/geometry.worker-*.js'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Artworks, sprites et cris : immuables, servis depuis le cache dès qu'ils ont été vus une fois.
            urlPattern: ({ url }) => url.hostname === 'raw.githubusercontent.com' && /^\/PokeAPI\/(sprites|cries)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pokeapi-media',
              expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Artworks redimensionnés (wsrv.nl).
            urlPattern: ({ url }) => url.hostname === 'wsrv.nl',
            handler: 'CacheFirst',
            options: {
              cacheName: 'images-optimized',
              expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Données JSON (API et miroir) : réponse immédiate depuis le cache, rafraîchie en arrière-plan.
            urlPattern: ({ url }) => url.hostname === 'pokeapi.co' || (url.hostname === 'raw.githubusercontent.com' && url.pathname.startsWith('/PokeAPI/api-data/')),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'pokeapi-data',
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    // Pas de manualChunks pour Three.js : il doit rester dans un chunk chargé à la demande
    // (React.lazy), sinon Vite l'ajoute aux modulepreload de toutes les pages.
    rollupOptions: {
      output: {
        manualChunks: (id) => (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id) ? 'react' : undefined),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

/**
 * Dónde vive la app dentro del dominio.
 *
 * En desarrollo es la raíz. En el VPS convive con otra app en la misma IP,
 * así que va colgada de /hormiga/. Se pasa por variable de entorno para que
 * el código no quede casado con una ruta concreta:
 *
 *   APP_BASE=hormiga npm run build
 *
 * Se normaliza acá adentro a propósito: aceptamos 'hormiga', '/hormiga' o
 * '/hormiga/' y siempre sale '/hormiga/'. Además de ser más cómodo, evita
 * que Git Bash en Windows convierta un valor que empieza con barra en una
 * ruta de Windows ('/hormiga/' -> 'C:/Program Files/Git/hormiga/'), que es
 * un error silencioso y desconcertante.
 */
const APP_BASE = (() => {
  const raw = (process.env.APP_BASE ?? '/').trim();
  const limpio = raw.replace(/^[A-Za-z]:/, '').replace(/^\/+|\/+$/g, '');
  return limpio ? `/${limpio}/` : '/';
})();

export default defineConfig({
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version) },
  base: APP_BASE,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        // start_url y scope tienen que apuntar al subdirectorio, o Android
        // instala la PWA apuntando a la raíz del server, donde vive otra app.
        start_url: APP_BASE,
        scope: APP_BASE,
        name: 'hormiga · economía de casa',
        short_name: 'hormiga',
        description: 'Qué compramos, para quién y cuánto gastamos en el hogar.',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'es-AR',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // La app tiene que abrir sin conexión y mostrar lo último que vio.
        // Las llamadas a la API van a red primero: datos viejos en una app de
        // plata es peor que un error honesto.
        navigateFallback: `${APP_BASE}index.html`,
        // Las navegaciones a la API (p. ej. la vuelta de OAuth de Mercado Libre) van al servidor.
        navigateFallbackDenylist: [/\/api\//],
        runtimeCaching: [
          { urlPattern: /\/api\/(?:assistant|transactions|accounts|categories|merchants)(?:\/|$|\?)/, handler: 'NetworkOnly' },
          { urlPattern: /\/api\/(?:shopping|auth|ml)(?:\/|$|\?)/, handler: 'NetworkOnly' },
          { urlPattern: /\/api\/events(?:\/|\?|$)/, handler: 'NetworkOnly' },
          { urlPattern: /\/api\/analytics\/installments(?:\?|$)/, handler: 'NetworkOnly' },
          { urlPattern: /\/api\/analytics\/(?:expenses|expense-options)(?:\?|$)/, handler: 'NetworkOnly' },
          { urlPattern: /\/api\/statements(?:\/|$)/, handler: 'NetworkOnly' },
          {
            urlPattern: /\/api\/.*/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.API_TARGET ?? 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});

import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    preact(),
    // version.json: o app consulta para mostrar o número da versão nova antes de atualizar
    { name: 'versao', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version }) }); } },
    VitePWA({
      registerType: 'prompt',
      // registro e troca de versão em src/atualizacao.js (workbox-window), que espera todas as abas ficarem livres
      injectRegister: false,
      includeAssets: ['logo-sm.png', 'favicon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'modelos/*.docx'],
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,png,docx,odttf,svg,woff2,json}'],
        globIgnores: ['version.json'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
      manifest: {
        name: 'GRAHL Campo – Perícias',
        short_name: 'GRAHL Campo',
        description: 'Preparação e trabalho de campo de perícias judiciais e extrajudiciais',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#F4F6FA',
        theme_color: '#1B365D',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
});

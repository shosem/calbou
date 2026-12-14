/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * CSP(GitHub Pagesはヘッダーを設定できないため <meta> で付与)。ビルド時のみ。dev はインラインスクリプトを使うため付けない。
 * 実行できるスクリプトは自サイトのみ、通信先は自サイトと Gemini API のみ。
 * style-src の 'unsafe-inline' は React/Recharts のインライン style 属性のため(スクリプトには許可しない)。
 * <meta> では frame-ancestors / report-uri / sandbox は効かない。
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' https://generativelanguage.googleapis.com",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const cspPlugin = () => ({
  name: 'calbou-csp',
  apply: 'build' as const,
  transformIndexHtml: (html: string) =>
    html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

export default defineConfig({
  base: './',
  plugins: [
    react(),
    cspPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg', 'favicon.ico'],
      manifest: {
        name: 'calbou｜筋トレのための、食事管理の相棒',
        short_name: 'calbou',
        lang: 'ja',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#ffffff',
        theme_color: '#177245',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // キャッシュ対象はアプリ本体のみ(外部APIと画像は対象外)
      workbox: {
        globPatterns: ['**/*.{html,js,css,png,svg,webmanifest}'],
        globIgnores: ['ogp.png', 'favicon-*.png'], // Xのクローラー用・予備。端末にはキャッシュしない
        navigateFallback: 'index.html',
        runtimeCaching: [],
      },
    }),
  ],
  test: { environment: 'node' },
});

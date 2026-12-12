import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * GitHub Pages HTTP başlığı ayarlamaya izin vermez. Bu yüzden CSP ve Referrer-Policy,
 * üretim derlemesinde <meta> etiketi olarak eklenir (geliştirme sunucusunda değil:
 * React'in hızlı yenileme betiği satır içidir). Netlify için public/_headers de geçerlidir.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  'upgrade-insecure-requests',
].join('; ');

function securityMeta(): Plugin {
  return {
    name: 'aurora-security-meta',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig({
  // Göreli yol: site hem alan adı kökünde (Netlify) hem de /aurora-26/ alt yolunda (GitHub Pages) çalışır.
  base: './',
  plugins: [react(), tailwindcss(), securityMeta()],
  build: { chunkSizeWarningLimit: 900 },
});

import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { RELAYS } from './src/config.js'
import { buildCsp, buildHeaders } from './src/csp.js'
import { LATEST_APK_CODE } from './src/config.js'

// Production-only security: CSP <meta> in index.html (fallback) + Cloudflare Pages `_headers`
// (the real policy, incl. frame-ancestors). Both come from RELAYS in config.js.
function securityHeaders() {
  return {
    name: 'campfire-security-headers',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: buildCsp(RELAYS) },
        injectTo: 'head-prepend',
      },
    ],
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: buildHeaders(RELAYS) })
      // Bundled Android apps ask the website "is there a newer app?" (native latestApp()).
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ code: LATEST_APK_CODE })}\n`,
      })
    },
  }
}

// Shown in Settings. Workers Builds sets WORKERS_CI_COMMIT_SHA; local builds say 'dev'.
// The website's build server names the commit; local builds (the Android app) ask git.
const gitCommit = () => {
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return null
  }
}
const VERSION = process.env.WORKERS_CI_COMMIT_SHA?.slice(0, 7) ?? gitCommit() ?? 'dev'

export default defineConfig({
  base: '/',
  define: { 'import.meta.env.CAMPFIRE_VERSION': JSON.stringify(VERSION) },
  plugins: [
    securityHeaders(),
    VitePWA({
      registerType: 'prompt', // user confirms updates; no silent code swaps
      injectRegister: false, // registered manually in main.js (CSP-safe, no inline script)
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        globIgnores: ['og.png'], // link-preview image: for crawlers, not worth precaching
        runtimeCaching: [], // cache NOTHING at runtime
        navigateFallback: '/index.html',
        // Never answer these with the app shell: the APK download and Android's link check.
        navigateFallbackDenylist: [/^\/campfire\.apk$/, /^\/\.well-known\//],
      },
      manifest: {
        name: 'Campfire',
        short_name: 'Campfire',
        description: "Private chat with people you've met in person, phone to phone.",
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#1b1410',
        theme_color: '#1b1410',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})

// Cloudflare Worker for Campfire. Serves the static app (dist/, with dist/_headers) and exactly
// one endpoint, POST /api/turn, which mints short-lived TURN credentials so two devices can still
// connect when a direct WebRTC path is impossible (e.g. carrier NAT). The TURN relay only ever
// forwards end-to-end-encrypted packets. This Worker never sees messages, rooms or identities.
//
// Secrets (Worker → Settings → Variables and Secrets), never in code:
//   TURN_KEY_ID, TURN_KEY_API_TOKEN  — from Cloudflare dashboard → Realtime → TURN Server.

import { turnCredentials } from './turn.js'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    // wrangler.jsonc routes only /api/* here; everything else is served as static assets.
    if (url.pathname === '/api/turn') return turnCredentials(request, env)
    return env.ASSETS.fetch(request)
  },
}

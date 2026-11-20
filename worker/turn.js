// TURN credential minting for POST /api/turn (see worker/index.js for routing and secrets).
// Kept out of the entry module: the Workers runtime treats every named export of the entry
// file as an entrypoint, so the entry may only export its default handler.

export const TTL_SECONDS = 24 * 60 * 60 // a credential must outlive the longest session

const API_HEADERS = {
  'content-type': 'application/json',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
}

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...API_HEADERS, ...extra } })

export async function turnCredentials(request, env, fetchImpl = fetch) {
  if (request.method !== 'POST')
    return json({ error: 'method not allowed' }, 405, { allow: 'POST' })
  // Only our own pages may ask: browsers always send Origin on POST, and it must match this host
  // (production or a preview). Not bulletproof against scripts, but stops casual hotlinking.
  const origin = new URL(request.url).origin
  if (request.headers.get('origin') !== origin) return json({ error: 'forbidden' }, 403)
  // TURN not configured: answer with no servers; the app falls back to direct connections only.
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ iceServers: [] })

  const upstream = await fetchImpl(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ ttl: TTL_SECONDS }),
    },
  ).catch(() => null)
  if (!upstream?.ok) return json({ error: 'turn unavailable' }, 502)
  const data = await upstream.json().catch(() => null)
  return json({ iceServers: onlyTurn(data?.iceServers), ttl: TTL_SECONDS })
}

// Keep only TURN entries (the app already has STUN) and drop port 53, which browsers block
// (it would only add a timeout). Returns [{ urls: string[], username, credential }].
export function onlyTurn(iceServers) {
  if (!Array.isArray(iceServers)) return []
  return iceServers
    .map((server) => {
      const urls = [server?.urls].flat().filter((u) => typeof u === 'string')
      const turn = urls.filter((u) => /^turns?:/i.test(u) && !/:53(\?|$)/.test(u))
      return { urls: turn, username: server?.username, credential: server?.credential }
    })
    .filter(
      (s) => s.urls.length && typeof s.username === 'string' && typeof s.credential === 'string',
    )
}

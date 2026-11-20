import { describe, expect, it } from 'vitest'
import worker from '../worker/index.js'
import { onlyTurn, turnCredentials, TTL_SECONDS } from '../worker/turn.js'

const ORIGIN = 'https://campfire.example.workers.dev'
const env = { TURN_KEY_ID: 'key123', TURN_KEY_API_TOKEN: 'secret-token' }
const post = (headers = { origin: ORIGIN }) =>
  new Request(`${ORIGIN}/api/turn`, { method: 'POST', headers })

const CLOUDFLARE_RESPONSE = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    {
      urls: [
        'turn:turn.cloudflare.com:3478?transport=udp',
        'turn:turn.cloudflare.com:53?transport=udp',
        'turn:turn.cloudflare.com:443?transport=tcp',
        'turns:turn.cloudflare.com:443?transport=tcp',
      ],
      username: 'u',
      credential: 'c',
    },
  ],
}

function fakeFetch(response = CLOUDFLARE_RESPONSE, ok = true) {
  const calls = []
  const impl = async (url, init) => {
    calls.push({ url, init })
    return { ok, json: async () => response }
  }
  return { impl, calls }
}

describe('turnCredentials', () => {
  it('calls Cloudflare with the server-side secret and returns only TURN servers', async () => {
    const { impl, calls } = fakeFetch()
    const res = await turnCredentials(post(), env, impl)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = await res.json()
    expect(body.ttl).toBe(TTL_SECONDS)
    expect(body.iceServers).toEqual([
      {
        urls: [
          'turn:turn.cloudflare.com:3478?transport=udp',
          'turn:turn.cloudflare.com:443?transport=tcp',
          'turns:turn.cloudflare.com:443?transport=tcp',
        ],
        username: 'u',
        credential: 'c',
      },
    ])
    expect(calls[0].url).toBe(
      'https://rtc.live.cloudflare.com/v1/turn/keys/key123/credentials/generate-ice-servers',
    )
    expect(calls[0].init.headers.authorization).toBe('Bearer secret-token')
    expect(JSON.parse(calls[0].init.body)).toEqual({ ttl: TTL_SECONDS })
  })

  it('never returns the API token', async () => {
    const res = await turnCredentials(post(), env, fakeFetch().impl)
    expect(await res.text()).not.toContain('secret-token')
  })

  it('rejects other origins and missing Origin', async () => {
    for (const headers of [{ origin: 'https://evil.example' }, {}]) {
      const res = await turnCredentials(post(headers), env, fakeFetch().impl)
      expect(res.status).toBe(403)
    }
  })

  it('rejects non-POST', async () => {
    const res = await turnCredentials(new Request(`${ORIGIN}/api/turn`), env, fakeFetch().impl)
    expect(res.status).toBe(405)
  })

  it('returns no servers when TURN is not configured (app falls back to direct)', async () => {
    const { impl, calls } = fakeFetch()
    const res = await turnCredentials(post(), {}, impl)
    expect(await res.json()).toEqual({ iceServers: [] })
    expect(calls).toHaveLength(0)
  })

  it('maps upstream failures to 502 without leaking details', async () => {
    const res = await turnCredentials(post(), env, fakeFetch({}, false).impl)
    expect(res.status).toBe(502)
    const failing = async () => {
      throw new Error('network')
    }
    expect((await turnCredentials(post(), env, failing)).status).toBe(502)
  })
})

describe('onlyTurn', () => {
  it('handles garbage input', () => {
    expect(onlyTurn(undefined)).toEqual([])
    expect(
      onlyTurn([null, { urls: 'turn:x:3478' }, { urls: 42, username: 'u', credential: 'c' }]),
    ).toEqual([])
  })

  it('accepts a single url string', () => {
    expect(onlyTurn([{ urls: 'turn:x:3478', username: 'u', credential: 'c' }])).toEqual([
      { urls: ['turn:x:3478'], username: 'u', credential: 'c' },
    ])
  })
})

describe('fetch routing', () => {
  it('serves everything except /api/turn from static assets', async () => {
    const seen = []
    const assetsEnv = {
      ASSETS: {
        fetch: async (req) => (seen.push(new URL(req.url).pathname), new Response('asset')),
      },
    }
    const res = await worker.fetch(new Request(`${ORIGIN}/index.html`), assetsEnv)
    expect(await res.text()).toBe('asset')
    expect(seen).toEqual(['/index.html'])
  })
})

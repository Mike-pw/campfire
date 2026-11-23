// Draws (2026-11-22): the building block for chores, "who makes supper", raffles and gift draws.
// PURE except for WebCrypto; unit-tested.
//
// Draw a winner, fairly ("commit, then reveal", decades old): every phone taking part first
// publishes a fingerprint c = SHA-256(r) of a random r it keeps to itself. When the organiser
// starts the draw, the set of people taking part is frozen and each reveals r. The result comes
// from all the r's together, so nobody (not even the organiser) can steer it. Someone who never
// reveals can stall a draw, never quietly change it: the app shows who it's waiting for.
//
// Draw names (Secret Santa): the organiser's phone makes the matches (nobody gets themselves or
// anyone they're kept apart from) and seals each person's match so only they can open it.
import { fromBase64url, randomBase64url, toBase64url } from './crypto.js'

const enc = new TextEncoder()
const sha = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
export const SECRET_RE = /^[A-Za-z0-9_-]{43}$/

export async function newCommit() {
  const r = randomBase64url(32)
  return { r, c: toBase64url(await sha(fromBase64url(r))) }
}

export async function revealMatches(r, c) {
  try {
    return SECRET_RE.test(r) && SECRET_RE.test(c) && toBase64url(await sha(fromBase64url(r))) === c
  } catch {
    return false
  }
}

// A deterministic stream of fair numbers from the combined reveals: SHA-256(seed || counter).
async function stream(reveals) {
  const sorted = [...reveals].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const seed = await sha(enc.encode(JSON.stringify(sorted)))
  let counter = 0
  let pool = []
  const next32 = async () => {
    if (!pool.length) {
      const block = await sha(new Uint8Array([...seed, ...enc.encode(String(counter++))]))
      for (let i = 0; i < 32; i += 4) {
        pool.push(
          ((block[i] << 24) | (block[i + 1] << 16) | (block[i + 2] << 8) | block[i + 3]) >>> 0,
        )
      }
    }
    return pool.shift()
  }
  // Uniform in [0, n): reject the top sliver that would favour small numbers.
  return async (n) => {
    const limit = Math.floor(0x1_0000_0000 / n) * n
    for (;;) {
      const x = await next32()
      if (x < limit) return x % n
    }
  }
}

// The options in a fair random order (Fisher–Yates), from everyone's reveals: [[userId, r]].
// Same reveals → same order on every phone. The first `pick` are the winners.
export async function drawOrder(options, reveals) {
  const rand = await stream(reveals)
  const out = [...options]
  for (let i = out.length - 1; i > 0; i--) {
    const j = await rand(i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// Secret Santa: who gives to whom. `apart`: pairs that mustn't draw each other (either way).
// Returns Map giver -> receiver, or null if no such match exists (e.g. too few people).
export function matchNames(people, apart = [], random = cryptoRandom) {
  const ids = [...new Set(people)]
  if (ids.length < 2) return null
  const blocked = new Set(apart.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]))
  const ok = (giver, receiver) => giver !== receiver && !blocked.has(`${giver}>${receiver}`)
  // Random tries first (fair); a small search if the rules are tight.
  for (let attempt = 0; attempt < 2000; attempt++) {
    const receivers = shuffle(ids, random)
    if (ids.every((g, i) => ok(g, receivers[i])))
      return new Map(ids.map((g, i) => [g, receivers[i]]))
  }
  const order = shuffle(ids, random)
  const used = new Set()
  const pairs = []
  const place = (i) => {
    if (i === order.length) return true
    for (const r of shuffle(ids, random)) {
      if (used.has(r) || !ok(order[i], r)) continue
      used.add(r)
      pairs.push([order[i], r])
      if (place(i + 1)) return true
      used.delete(r)
      pairs.pop()
    }
    return false
  }
  return place(0) ? new Map(pairs) : null
}

function cryptoRandom(n) {
  const limit = Math.floor(0x1_0000_0000 / n) * n
  for (;;) {
    const [x] = crypto.getRandomValues(new Uint32Array(1))
    if (x < limit) return x % n
  }
}

function shuffle(list, random) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// A small, simplified brain-computer interface.
//
//   1. Patches of cortex in the hand area each respond most to one direction of movement
//      ("cosine tuning", seen in human ECoG: Schalk et al. 2007).
//   2. Each contact only hears the patches right next to it, plus noise. ECoG is a local signal,
//      spreading about 3 mm (Dubey & Ray 2019, measured in monkeys).
//   3. A linear decoder is trained on a short practice run, then turns signals into movement.
//
// Nothing here says "far away = bad control". That comes out of steps 1 to 3 by itself.
// NOISE, PATCHES and DRIFT are guesses, picked so a well placed grid is good but not perfect.

export const STEP = 1 / 20 // seconds between readings
const HEARING = 2.2 // mm. Contact radius (1.15) plus the 1.5 mm half-width of the spread, softened.
const PATCHES = 420
const NOISE = 0.09
const DRIFT = 0.6 // how much of each reading's noise carries over to the next
const PRACTICE = 600 // readings used to train the decoder
const CHECK = 600 // readings used to test it

function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const gaussian = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())

// Patches scattered over the hand area. Neighbors prefer similar directions.
// Returns flat [across, along] offsets in mm plus the direction each one prefers.
export function makePatches(radius) {
  const r = random(11)
  const waves = Array.from({ length: 5 }, () => [gaussian(r) * 0.16, gaussian(r) * 0.16, r() * 6.28])
  return Array.from({ length: PATCHES }, () => {
    const d = radius * Math.sqrt(r())
    const a = r() * 2 * Math.PI
    const x = Math.cos(a) * d
    const y = Math.sin(a) * d
    const sum = waves.reduce((s, [u, v, p]) => s + Math.sin(u * x + v * y + p), 0)
    return { x, y, prefers: sum * 1.6 + gaussian(r) * 0.3 }
  })
}

// How each contact responds to movement across and up: one [x, y] pair per contact.
export function listen(contacts, patches, radius) {
  // What a contact in the middle of the area would hear if every patch agreed.
  const full = (PATCHES / (Math.PI * radius * radius)) * 2 * Math.PI * HEARING * HEARING
  return contacts.map((c) => {
    let x = 0
    let y = 0
    for (const p of patches) {
      const d2 = (c.x - p.point.x) ** 2 + (c.y - p.point.y) ** 2 + (c.z - p.point.z) ** 2
      const w = Math.exp(-d2 / (2 * HEARING * HEARING)) / full
      x += w * Math.cos(p.prefers)
      y += w * Math.sin(p.prefers)
    }
    return [x, y]
  })
}

// Solve A w = b for two right-hand sides at once.
function solve(A, B) {
  const n = A.length
  const m = A.map((row, i) => [...row, ...B[i]])
  for (let i = 0; i < n; i++) {
    let p = i
    for (let k = i + 1; k < n; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k
    ;[m[i], m[p]] = [m[p], m[i]]
    for (let k = 0; k < n; k++) {
      if (k === i) continue
      const f = m[k][i] / m[i][i]
      for (let j = i; j < n + 2; j++) m[k][j] -= f * m[i][j]
    }
  }
  return m.map((row, i) => [row[n] / row[i], row[n + 1] / row[i]])
}

export function makeDecoder(tuning, seed = 5) {
  const r = random(seed)
  const n = tuning.length
  const noise = new Float64Array(n)
  const fresh = NOISE * Math.sqrt(1 - DRIFT * DRIFT)

  // One reading from every contact while the person intends to move at (x, y).
  const read = (x, y) =>
    tuning.map(([tx, ty], i) => {
      noise[i] = DRIFT * noise[i] + fresh * gaussian(r)
      return tx * x + ty * y + noise[i]
    })

  // Practice: the person imagines known movements, and we fit signals to movement.
  const intent = [0, 0]
  const practice = () => {
    for (const k of [0, 1]) intent[k] = 0.9 * intent[k] + 0.31 * gaussian(r)
    return intent
  }
  const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)))
  const B = Array.from({ length: n }, () => [0, 0])
  for (let t = 0; t < PRACTICE; t++) {
    const [x, y] = practice()
    const s = read(x, y)
    for (let i = 0; i < n; i++) {
      B[i][0] += s[i] * x
      B[i][1] += s[i] * y
      for (let j = 0; j < n; j++) A[i][j] += s[i] * s[j]
    }
  }
  const weights = solve(A, B)
  const raw = (s) => {
    let x = 0
    let y = 0
    for (let i = 0; i < n; i++) {
      x += s[i] * weights[i][0]
      y += s[i] * weights[i][1]
    }
    return [x, y]
  }

  // Check it on new movements: how well does the output match what was intended?
  const sums = [0, 1].map(() => ({ ab: 0, aa: 0, bb: 0 }))
  for (let t = 0; t < CHECK; t++) {
    const want = practice()
    const got = raw(read(want[0], want[1]))
    for (const k of [0, 1]) {
      sums[k].ab += want[k] * got[k]
      sums[k].aa += want[k] ** 2
      sums[k].bb += got[k] ** 2
    }
  }
  const match = sums.map((s) => Math.max(0, s.ab / Math.sqrt(s.aa * s.bb || 1)))
  // Like a real decoder, turn the volume up until output speed matches intended speed.
  const gain = sums.map((s) => Math.sqrt(s.aa / (s.bb || 1)))

  return {
    // 0 = no control, 1 = perfect.
    control: (match[0] + match[1]) / 2,
    decode(x, y) {
      const [a, b] = raw(read(x, y))
      return [a * gain[0], b * gain[1]]
    },
  }
}

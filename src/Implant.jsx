import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { CONTACTS, HALF, PER_SIDE } from './grid'

const CORNER = 5

const Y = new THREE.Vector3(0, 1, 0)
// Sheet outline: a rounded square, built as rings growing out from the middle.
const AROUND = 96
const PROFILE = [[0, 1.15], [0.2, 1.15], [0.4, 1.15], [0.6, 1.15], [0.8, 1.15], [0.95, 1.15], [0.985, 1.05], [1, 0.75], [1, 0.25]]
const OUTLINE = Array.from({ length: AROUND }, (_, i) => {
  const t = (i / AROUND) * Math.PI * 2
  const inner = HALF - CORNER
  // March out from the center until the rounded square's edge.
  let lo = 0
  let hi = HALF * 1.5
  for (let k = 0; k < 24; k++) {
    const r = (lo + hi) / 2
    const qx = Math.max(Math.abs(Math.cos(t) * r) - inner, 0)
    const qy = Math.max(Math.abs(Math.sin(t) * r) - inner, 0)
    if (Math.hypot(qx, qy) < CORNER) lo = r
    else hi = r
  }
  return [Math.cos(t) * lo, Math.sin(t) * lo]
})
const RIM = OUTLINE.map(([x, y]) => [x * 0.99, y * 0.99])
const SHEET_INDEX = []
for (let r = 0; r < PROFILE.length - 1; r++)
  for (let i = 0; i < AROUND; i++) {
    const a = r * AROUND + i
    const b = r * AROUND + ((i + 1) % AROUND)
    SHEET_INDEX.push(a, a + AROUND, b + AROUND, a, b + AROUND, b)
  }

// Wires: out of each contact, up the gap beside its column, then in to the lead.
function smoothCorners(points, times = 3) {
  let p = points
  for (let k = 0; k < times; k++) {
    const out = [p[0]]
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]]
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25])
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
    }
    out.push(p[p.length - 1])
    p = out
  }
  return p
}
function subdivide(points, max = 2.5) {
  const out = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / max)
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}
const WIRES = CONTACTS.map(([x, y], i) => {
  const col = i % PER_SIDE
  const row = Math.floor(i / PER_SIDE)
  const side = col < PER_SIDE / 2 ? 1 : -1
  const lane = x + side * (3.1 + (PER_SIDE - 1 - row) * 0.55)
  const order = side > 0 ? col * PER_SIDE + (PER_SIDE - 1 - row) : (PER_SIDE - 1 - col) * PER_SIDE + (PER_SIDE - 1 - row)
  const exit = side * (-1.7 + order * 0.2)
  const turn = 18.9 - (side > 0 ? col : PER_SIDE - 1 - col) * 0.9 - (PER_SIDE - 1 - row) * 0.18
  return subdivide(smoothCorners([[x, y], [x + side * 1.6, y], [lane, y + 1.6], [lane, turn], [exit, turn + 0.6], [exit, HALF + 1]]))
})

function build(points, index) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap((p) => p.point.toArray()), 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(points.flatMap((p) => p.normal.toArray()), 3))
  g.setIndex(index)
  return g
}

function sheetGeometry(at) {
  const points = PROFILE.flatMap(([s, h]) => OUTLINE.map(([x, y]) => at(x * s, y * s, h)))
  const g = build(points, SHEET_INDEX)
  g.computeVertexNormals()
  return g
}

function wireGeometry(at) {
  const points = []
  const index = []
  for (const path of WIRES) {
    const start = points.length
    path.forEach(([x, y], i) => {
      const a = path[Math.max(i - 1, 0)]
      const b = path[Math.min(i + 1, path.length - 1)]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const w = 0.085
      const nx = (-(b[1] - a[1]) / len) * w
      const ny = ((b[0] - a[0]) / len) * w
      points.push(at(x + nx, y + ny, 0.8), at(x - nx, y - ny, 0.8))
      if (i) {
        const k = start + i * 2
        index.push(k - 2, k - 1, k, k - 1, k + 1, k)
      }
    })
  }
  return build(points, index)
}

// The lead: follows the brain for a moment, then lifts away to a connector tail.
const LEAD_RINGS = 16
function leadCurve({ at, up, right }) {
  const edge = at(0, HALF - 1.5, 0.75)
  const near = at(0, HALF + 5, 1.4)
  const off = at(0, HALF + 10, 3.2)
  const go = (u, n, r) => off.point.clone().addScaledVector(up, u).addScaledVector(off.normal, n).addScaledVector(right, r)
  return new THREE.CatmullRomCurve3([edge.point, near.point, off.point, go(9, 7, 1), go(17, 18, 4), go(22, 32, 9), go(23, 47, 16), go(21, 60, 24)])
}

export default function Implant({ field, hand, handRadius, onGrab }) {
  const cups = useRef()
  const metal = useRef()
  const glow = useRef()
  const rings = useRef()
  const [hover, setHover] = useState(false)

  const parts = useMemo(() => {
    const curve = leadCurve(field)
    return {
      field,
      curve,
      sheet: sheetGeometry(field.at),
      rim: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(RIM.map(([x, y]) => field.at(x, y, 0.7).point), true), 192, 0.42, 8, true),
      wires: wireGeometry(field.at),
      lead: new THREE.TubeGeometry(curve, 72, 1.15, 14),
      core: new THREE.TubeGeometry(curve, 72, 0.5, 8),
    }
  }, [field])
  useEffect(() => () => ['sheet', 'rim', 'wires', 'lead', 'core'].forEach((k) => parts[k].dispose()), [parts])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3()
    CONTACTS.forEach(([x, y], i) => {
      const { point, normal } = parts.field.at(x, y, 0.9)
      q.setFromUnitVectors(Y, normal)
      m.compose(point, q, s.set(1, 1, 1))
      cups.current.setMatrixAt(i, m)
      metal.current.setMatrixAt(i, m)
      // Contacts light up when they are over the hand area.
      const over = 1 - THREE.MathUtils.smoothstep(point.distanceTo(hand), handRadius - 2, handRadius + 3)
      m.compose(point.addScaledVector(normal, 0.33), q, s.setScalar(Math.max(over, 1e-4)))
      glow.current.setMatrixAt(i, m)
    })
    for (let i = 0; i < LEAD_RINGS; i++) {
      const t = 0.62 + (i / (LEAD_RINGS - 1)) * 0.36
      q.setFromUnitVectors(Y, parts.curve.getTangentAt(t))
      m.compose(parts.curve.getPointAt(t), q, s.set(1, 1, 1))
      rings.current.setMatrixAt(i, m)
    }
    for (const ref of [cups, metal, glow, rings]) {
      ref.current.instanceMatrix.needsUpdate = true
      ref.current.computeBoundingSphere()
    }
  }, [parts, hand, handRadius])

  useEffect(() => {
    document.body.style.cursor = hover ? 'grab' : ''
    return () => { document.body.style.cursor = '' }
  }, [hover])

  const dish = useMemo(
    () => new THREE.LatheGeometry([[0, 0.3], [1.3, 0.3], [1.42, 0.42], [1.8, 0.42], [2, 0.3], [2, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 40),
    [],
  )
  const n = PER_SIDE ** 2

  return (
    <group
      onPointerDown={(e) => { e.stopPropagation(); onGrab(e.pointerId) }}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true) }}
      onPointerOut={() => setHover(false)}
    >
      <mesh geometry={parts.sheet} castShadow renderOrder={3}>
        <meshPhysicalMaterial color="#dfe9ee" transparent opacity={hover ? 0.34 : 0.26} roughness={0.16} clearcoat={1} clearcoatRoughness={0.12} specularIntensity={1} envMapIntensity={1.3} depthWrite={false} />
      </mesh>
      <mesh geometry={parts.rim} renderOrder={3}>
        <meshPhysicalMaterial color="#eef6fa" transparent opacity={hover ? 0.62 : 0.42} roughness={0.18} clearcoat={1} envMapIntensity={1.8} depthWrite={false} />
      </mesh>
      <mesh geometry={parts.wires} renderOrder={1}>
        <meshStandardMaterial color="#e9c48a" metalness={1} roughness={0.3} side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh ref={cups} args={[undefined, undefined, n]} renderOrder={2}>
        <torusGeometry args={[2.1, 0.24, 10, 40]} onUpdate={(g) => { if (!g.userData.flat) { g.rotateX(Math.PI / 2); g.userData.flat = true } }} />
        <meshPhysicalMaterial color="#eef4f7" transparent opacity={0.5} roughness={0.15} clearcoat={1} />
      </instancedMesh>
      <instancedMesh ref={metal} args={[dish, undefined, n]} castShadow>
        <meshStandardMaterial color="#eceef1" metalness={0.7} roughness={0.38} envMapIntensity={2.2} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={glow} args={[undefined, undefined, n]} renderOrder={4}>
        <cylinderGeometry args={[1.25, 1.25, 0.06, 32]} />
        <meshBasicMaterial color="#8fd8ff" toneMapped={false} />
      </instancedMesh>

      <mesh geometry={parts.lead} castShadow renderOrder={3}>
        <meshPhysicalMaterial color="#dfe9ee" transparent opacity={0.34} roughness={0.2} clearcoat={1} clearcoatRoughness={0.15} depthWrite={false} />
      </mesh>
      <mesh geometry={parts.core} castShadow>
        <meshStandardMaterial color="#d9b27a" metalness={0.9} roughness={0.38} />
      </mesh>
      <instancedMesh ref={rings} args={[undefined, undefined, LEAD_RINGS]} castShadow>
        <cylinderGeometry args={[1.24, 1.24, 1.15, 28]} />
        <meshStandardMaterial color="#eceef1" metalness={0.75} roughness={0.34} envMapIntensity={2.2} />
      </instancedMesh>
    </group>
  )
}

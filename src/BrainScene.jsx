import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Bvh, Environment, Lightformer, OrbitControls, useGLTF } from '@react-three/drei'
import gsap from 'gsap'
import * as THREE from 'three'
import Atlas from './Atlas'
import Implant from './Implant'
import { listen, makePatches } from './decoder'
import { CONTACTS, REACH } from './grid'
import { makeField, makeSurface, tangents } from './surface'
import { makeTissue } from './tissue'

// Units are millimetres: +x is the person's right, +y is up, -z is the front of the head.
const BRAIN = `${import.meta.env.BASE_URL}brain.glb`
// The smooth outer surface the implant rests on. It bridges the grooves between folds.
const ENVELOPE = `${import.meta.env.BASE_URL}envelope.glb`

// Average fMRI hand-area peak from 8 people (PMC6675158, Table 2: MNI -37.1, -25.6, 62.5), moved
// straight out to the envelope. On this brain it lands on the motor strip (precentral gyrus).
const HAND = new THREE.Vector3(-43.1, 63, 4.9)
const HAND_RADIUS = 10

const ABOVE = 90
const BELOW = -75
const START = new THREE.Vector3(-62, 28, -42)
const CAMERA = [-374, 190, -106]

function findMesh(gltf, name) {
  let found
  gltf.scene.traverse((o) => {
    if (o.isMesh && (o.name === name || o.parent?.name === name)) found = o
  })
  return found
}

function Scene({ showTarget, regions, onDistance, onMove, onTuning, nudgeRef }) {
  const brain = useGLTF(BRAIN)
  const envelope = useGLTF(ENVELOPE)
  const { camera, gl, controls, invalidate } = useThree()

  // The realistic brain shows below this height, the colored diagram above it.
  const [cut] = useState(() => ({ value: ABOVE }))
  const [mix, setMix] = useState(0)
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tween = gsap.to(cut, {
      value: regions ? BELOW : ABOVE,
      duration: still ? 0 : 1.1,
      ease: 'power2.inOut',
      onStart: () => setMix(0.5),
      onUpdate: invalidate,
      onComplete: () => { setMix(regions ? 1 : 0); invalidate() },
    })
    return () => tween.kill()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(regions), cut, invalidate])

  const tissue = useMemo(() => {
    const shared = { hand: HAND, handRadius: HAND_RADIUS, cut }
    const cortex = makeTissue(shared)
    const leaves = makeTissue({ ...shared, folia: true, clearcoat: 0.35 })
    const vessel = makeTissue({ ...shared, blush: false, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.18 })
    return { cortex, brainstem: cortex, cerebellum: leaves, veins: vessel, arteries: vessel }
  }, [cut])
  useLayoutEffect(() => {
    for (const [name, material] of Object.entries(tissue)) {
      const mesh = findMesh(brain, name)
      mesh.material = material
      mesh.receiveShadow = true
      mesh.castShadow = name === 'cortex' || name === 'cerebellum'
    }
    invalidate()
  }, [brain, tissue, invalidate])

  useEffect(() => {
    const tweens = [...new Set(Object.values(tissue))].map((m) =>
      gsap.to(m.userData.uniforms.uShow, { value: showTarget ? 1 : 0, duration: 0.5, onUpdate: invalidate }),
    )
    return () => tweens.forEach((t) => t.kill())
  }, [showTarget, tissue, invalidate])

  // If the hand area is out of sight when you ask to see it, turn the brain toward you.
  useEffect(() => {
    if (!showTarget) return
    const from = camera.position.clone().normalize()
    if (from.dot(HAND.clone().normalize()) > 0.45) return
    const distance = camera.position.length()
    const turn = new THREE.Quaternion().setFromUnitVectors(from, new THREE.Vector3(...CAMERA).normalize())
    const at = { t: 0 }
    const tween = gsap.to(at, {
      t: 1, duration: 0.9, ease: 'power2.inOut',
      onUpdate: () => {
        const q = new THREE.Quaternion().slerp(turn, at.t)
        camera.position.copy(from).applyQuaternion(q).multiplyScalar(distance)
        invalidate()
      },
    })
    return () => tween.kill()
  }, [showTarget, camera, invalidate])

  const surface = useMemo(() => {
    const mesh = findMesh(envelope, 'envelope')
    mesh.updateWorldMatrix(true, false)
    return makeSurface(mesh)
  }, [envelope])

  const [place, setPlace] = useState(() => surface.drop(START, START.clone().normalize()))
  const [grabbed, setGrabbed] = useState(null)

  const field = useMemo(() => makeField(surface, place, REACH), [surface, place])

  // Lay the hand area's patches on the surface once, then work out what each contact hears.
  const patches = useMemo(() => {
    const spot = surface.drop(HAND, HAND.clone().normalize())
    const { at } = makeField(surface, spot, { half: HAND_RADIUS + 2, top: HAND_RADIUS + 2 })
    return makePatches(HAND_RADIUS).map((p) => ({ prefers: p.prefers, point: at(p.x, p.y).point }))
  }, [surface])
  useEffect(() => {
    onDistance(place.point.distanceTo(HAND))
    onTuning(listen(CONTACTS.map(([x, y]) => field.at(x, y).point), patches, HAND_RADIUS))
  }, [place, field, patches, onDistance, onTuning])

  // While the implant is held, follow the pointer and keep the brain still.
  useEffect(() => {
    if (grabbed === null || !controls) return
    controls.enabled = false
    const move = (e) => {
      if (e.pointerId !== grabbed) return
      const box = gl.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(
        ((e.clientX - box.left) / box.width) * 2 - 1,
        1 - ((e.clientY - box.top) / box.height) * 2,
      )
      const hit = surface.fromCamera(ndc, camera)
      if (hit) { setPlace(hit); onMove() }
    }
    const drop = (e) => { if (e.pointerId === grabbed) setGrabbed(null) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', drop)
    return () => {
      controls.enabled = true
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', drop)
    }
  }, [grabbed, controls, camera, gl, surface, onMove])

  // Arrow keys slide the implant 3 mm at a time.
  useEffect(() => {
    nudgeRef.current = (x, y) => {
      onMove()
      setPlace((p) => {
        const { right, up } = tangents(p.normal)
        const flat = p.point.clone().addScaledVector(right, x * 3).addScaledVector(up, y * 3)
        return surface.drop(flat, p.normal) ?? p
      })
    }
  }, [nudgeRef, surface, onMove])

  return (
    <>
      {/* Blocking pointer events here stops the implant being grabbed through the brain. In the
          region view it must not, or this hidden brain steals the hover from the regions. */}
      <primitive object={brain.scene} visible={mix < 1} {...(regions ? {} : { onPointerDown: block, onPointerOver: block })} />
      {/* Never drawn. It is here so <Bvh> speeds up the many surface lookups. */}
      <primitive object={envelope.scene} visible={false} />
      {!regions && mix < 1 && <Implant field={field} hand={HAND} handRadius={HAND_RADIUS} onGrab={setGrabbed} />}
      {(regions || mix > 0) && (
        <Suspense fallback={null}>
          <Atlas cut={cut} view="surface" onSelect={block} onHover={block} {...regions} />
        </Suspense>
      )}
    </>
  )
}

const block = (e) => e?.stopPropagation?.()

// Glides in on load, and back to the first view on "Start over".
function CameraMoves({ resetKey }) {
  const { camera, invalidate, size } = useThree()
  const fit = Math.max(1, 0.92 / (size.width / size.height))
  const lastFit = useRef(fit)
  useEffect(() => {
    const home = new THREE.Vector3(...CAMERA).multiplyScalar(lastFit.current)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!resetKey) camera.position.copy(home).multiplyScalar(1.25)
    const tween = gsap.to(camera.position, {
      x: home.x, y: home.y, z: home.z,
      duration: still ? 0 : resetKey ? 0.9 : 2.2,
      ease: 'power3.out',
      onUpdate: invalidate,
    })
    const stop = () => tween.kill()
    window.addEventListener('pointerdown', stop)
    return () => { stop(); window.removeEventListener('pointerdown', stop) }
  }, [camera, invalidate, resetKey])
  // When the view changes shape, step back or in without losing the angle you picked.
  useEffect(() => {
    if (fit === lastFit.current) return
    camera.position.multiplyScalar(fit / lastFit.current)
    lastFit.current = fit
    invalidate()
  }, [camera, fit, invalidate])
  return null
}

function Lights() {
  return (
    <>
      <directionalLight
        position={[-170, 300, -120]} intensity={2.35} color="#fff3e8" castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.6}
        shadow-camera-left={-125} shadow-camera-right={125} shadow-camera-top={125} shadow-camera-bottom={-125}
        shadow-camera-near={100} shadow-camera-far={600}
      />
      <directionalLight position={[120, 60, 260]} intensity={2.4} color="#a9c8ff" />
      <Environment frames={1} resolution={256} environmentIntensity={0.55}>
        <Lightformer form="rect" intensity={5} color="#fff4ea" position={[-6, 7, -3]} scale={[6, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={7} color="#cfe0ff" position={[1, 3, 8]} scale={[9, 1.4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[-8, 0, 3]} scale={[1.2, 7, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.2} color="#ffd9c8" position={[3, -6, -4]} scale={[8, 4, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  )
}

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

export default function BrainScene({ resetKey, ...props }) {
  const nudge = useRef(() => {})
  return (
    <section
      className="stage"
      tabIndex={0}
      aria-label="3D brain with a movable implant. Use the arrow keys to slide the implant."
      onKeyDown={(e) => {
        const step = ARROWS[e.key]
        if (!step) return
        e.preventDefault()
        nudge.current(...step)
      }}
    >
      <Canvas shadows="percentage" frameloop="demand" camera={{ position: CAMERA, fov: 30, near: 20, far: 1500 }} dpr={[1, 2]}>
        <Suspense fallback={null}>
          <Lights />
          <Bvh firstHitOnly>
            <Scene key={resetKey} {...props} nudgeRef={nudge} />
          </Bvh>
          <CameraMoves resetKey={resetKey} />
        </Suspense>
        <OrbitControls makeDefault enablePan={false} zoomSpeed={0.4} dampingFactor={0.07} minDistance={170} maxDistance={900} />
      </Canvas>
    </section>
  )
}

useGLTF.preload(BRAIN)
useGLTF.preload(ENVELOPE)
useGLTF.preload(`${import.meta.env.BASE_URL}atlas.glb`)

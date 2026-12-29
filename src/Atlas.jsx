import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import gsap from 'gsap'
import * as THREE from 'three'
import { REGIONS, inView } from './regions'

const ATLAS = `${import.meta.env.BASE_URL}atlas.glb`
// Thin sheets of cortex that hide the solid structures behind them.
const SHEET = new Set(['insula', 'cingulate'])
const SOLID = new Set(['hippocampus', 'amygdala', 'thalamus', 'basalganglia'])

// Colored glass: see-through face on, brighter at the edges. `cut` hides everything below it,
// which is how the diagram sweeps in over the realistic brain.
function makeGlass(color, cut) {
  const uniforms = { uAlpha: { value: 0 }, uRim: { value: 0 }, uLift: { value: 0 }, uCut: cut }
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.4, transparent: true, envMapIntensity: 0.7 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHeight;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHeight = (modelMatrix * vec4(transformed, 1.0)).y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHeight;\nuniform float uAlpha, uRim, uLift, uCut;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHeight < uCut) discard;')
      .replace(
        '#include <opaque_fragment>',
        `float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
        outgoingLight += diffuseColor.rgb * (uLift + 0.55 * edge);
        diffuseColor.a = clamp(uAlpha + uRim * edge, 0.0, 1.0);
        #include <opaque_fragment>`,
      )
  }
  material.userData.uniforms = uniforms
  return material
}

// Fills in depth without drawing, so only the nearest layer of glass shows.
function makeDepthOnly(cut) {
  const material = new THREE.MeshBasicMaterial({ colorWrite: false })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCut = cut
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHeight;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHeight = (modelMatrix * vec4(transformed, 1.0)).y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHeight;\nuniform float uCut;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHeight < uCut) discard;')
  }
  return material
}

function look(id, { view, selected, hovered }) {
  const region = REGIONS[id]
  const active = region && inView(id, view)
  if (SOLID.has(id) && view === 'surface') return { alpha: 0, rim: 0, lift: 0 }
  if (!active) return view === 'deep' ? { alpha: 0.03, rim: 0.2, lift: 0 } : { alpha: 0.14, rim: 0.25, lift: 0 }
  if (id === selected) return { alpha: 0.9, rim: 0.1, lift: 0.22 }
  const base = view === 'deep' ? (SHEET.has(id) ? 0.5 : 1) : 0.44
  const alpha = selected ? base * 0.4 : base
  return { alpha: id === hovered ? alpha + 0.22 : alpha, rim: selected ? 0.25 : 0.45, lift: id === hovered ? 0.14 : 0.03 }
}

export default function Atlas({ cut, view, selected, hovered, turnTo, onSelect, onHover }) {
  const gltf = useGLTF(ATLAS)
  const { camera, controls, invalidate } = useThree()

  const parts = useMemo(() => {
    gltf.scene.updateWorldMatrix(true, true)
    const found = []
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return
      const id = REGIONS[o.name] ? o.name : REGIONS[o.parent?.name] ? o.parent.name : 'none'
      found.push({ id, geometry: o.geometry, matrix: o.matrixWorld.clone(), glass: makeGlass(REGIONS[id]?.color ?? '#8a93a0', cut) })
    })
    return found
  }, [gltf, cut])
  const depthOnly = useMemo(() => makeDepthOnly(cut), [cut])

  useEffect(() => {
    const tweens = parts.flatMap(({ id, glass }) => {
      const to = look(id, { view, selected, hovered })
      const u = glass.userData.uniforms
      return [[u.uAlpha, to.alpha], [u.uRim, to.rim], [u.uLift, to.lift]].map(([uniform, value]) =>
        gsap.to(uniform, { value, duration: 0.3, onUpdate: invalidate }),
      )
    })
    return () => tweens.forEach((t) => t.kill())
  }, [parts, view, selected, hovered, invalidate])

  // Stepping through regions with the arrows turns the brain so the region faces you.
  useEffect(() => {
    const part = turnTo && parts.find((p) => p.id === turnTo.id)
    if (!part || SOLID.has(part.id)) return
    const p = part.geometry.attributes.position
    const sum = new THREE.Vector3()
    const v = new THREE.Vector3()
    let count = 0
    for (let i = 0; i < p.count; i += 7) {
      v.fromBufferAttribute(p, i).applyMatrix4(part.matrix)
      if (v.x < 0) { sum.add(v); count++ }
    }
    if (!count) return
    const aim = sum.divideScalar(count).normalize()
    if (part.id === 'cingulate') aim.set(0.9, 0.4, -0.2).normalize()
    const from = camera.position.clone().normalize()
    const distance = camera.position.length()
    const turn = new THREE.Quaternion().setFromUnitVectors(from, aim)
    const none = new THREE.Quaternion()
    const at = { t: 0 }
    const tween = gsap.to(at, {
      t: 1, duration: 0.9, ease: 'power2.inOut',
      onUpdate: () => {
        const q = none.clone().slerp(turn, at.t)
        camera.position.copy(from).applyQuaternion(q).multiplyScalar(distance)
        controls?.update()
        invalidate()
      },
    })
    return () => tween.kill()
  }, [turnTo, parts, camera, controls, invalidate])

  return (
    <group>
      {parts.map(({ id, geometry, matrix, glass }) => {
        const solid = SOLID.has(id)
        const live = id !== 'none' && inView(id, view)
        if (solid && view === 'surface') return null
        return (
          <group key={id} matrix={matrix} matrixAutoUpdate={false}>
            {!solid && view === 'surface' && <mesh geometry={geometry} material={depthOnly} renderOrder={1} raycast={ignore} />}
            <mesh
              geometry={geometry}
              material={glass}
              renderOrder={live && view === 'deep' ? (SHEET.has(id) ? 2 : 1) : 3}
              {...(live
                ? {
                    onClick: (e) => { e.stopPropagation(); if (e.delta < 5) onSelect(id) },
                    onPointerMove: (e) => { e.stopPropagation(); onHover(id, e.nativeEvent) },
                    onPointerOut: () => onHover(null),
                  }
                : { raycast: ignore })}
            />
          </group>
        )
      })}
    </group>
  )
}

const ignore = () => {}

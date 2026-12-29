import * as THREE from 'three'

const UP = new THREE.Vector3(0, 1, 0)

// Finds points on the smooth outer surface that an electrode grid rests on.
export function makeSurface(mesh) {
  const ray = new THREE.Raycaster()
  ray.firstHitOnly = true
  const { position, normal } = mesh.geometry.attributes
  const first = () => {
    const hit = ray.intersectObject(mesh, false)[0]
    if (!hit) return null
    const ids = [hit.face.a, hit.face.b, hit.face.c]
    const v = ids.map((i) => new THREE.Vector3().fromBufferAttribute(position, i))
    const n = ids.map((i) => new THREE.Vector3().fromBufferAttribute(normal, i))
    return {
      point: hit.point.clone(),
      normal: THREE.Triangle.getInterpolation(hit.point, ...v, ...n, new THREE.Vector3()).normalize(),
    }
  }
  return {
    fromCamera(ndc, camera) {
      ray.setFromCamera(ndc, camera)
      return first()
    },
    // Snap a nearby point onto the surface, travelling along `along`.
    drop(point, along) {
      ray.set(point.clone().addScaledVector(along, 30), along.clone().negate())
      return first()
    },
  }
}

export function tangents(normal) {
  const right = new THREE.Vector3().crossVectors(UP, normal)
  if (right.lengthSq() < 1e-4) right.set(1, 0, 0)
  right.normalize()
  return { right, up: new THREE.Vector3().crossVectors(normal, right).normalize() }
}

// Sample the surface once under the whole implant. Every part of the implant is then bent
// over it by looking up `at(across, along, height)`, all in mm from the implant's center.
export function makeField(surface, place, { half, top }) {
  const step = 3
  const nx = Math.ceil((half * 2) / step) + 1
  const ny = Math.ceil((half + top) / step) + 1
  const { right, up } = tangents(place.normal)
  const grid = []
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const flat = place.point
        .clone()
        .addScaledVector(right, i * step - half)
        .addScaledVector(up, j * step - half)
      grid.push(surface.drop(flat, place.normal) ?? { point: flat, normal: place.normal })
    }
  const mix = (key, x, y) => {
    const u = THREE.MathUtils.clamp((x + half) / step, 0, nx - 1.001)
    const v = THREE.MathUtils.clamp((y + half) / step, 0, ny - 1.001)
    const i = Math.floor(u)
    const j = Math.floor(v)
    const a = grid[j * nx + i][key].clone().lerp(grid[j * nx + i + 1][key], u - i)
    const b = grid[(j + 1) * nx + i][key].clone().lerp(grid[(j + 1) * nx + i + 1][key], u - i)
    return a.lerp(b, v - j)
  }
  const at = (x, y, height = 0) => {
    const normal = mix('normal', x, y).normalize()
    return { point: mix('point', x, y).addScaledVector(normal, height), normal }
  }
  return { at, up, right }
}

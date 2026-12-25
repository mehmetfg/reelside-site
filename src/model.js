// Reads the meshes packed by tools/pack_model.py and dresses them in the app's own finishes (spindle: FoldMaterials.swift).
import * as THREE from 'three'

const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace)

export async function loadModel(base) {
  const [table, blob] = await Promise.all([
    fetch(`${base}/model.json`).then((r) => r.json()),
    fetch(`${base}/model.bin.gz`).then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
  ])
  const bytes = new Uint8Array(blob), parts = {}
  for (const p of table.parts) {
    const n = p.count
    const column = (i) => {
      const [lo, step] = p.columns[i], at = p.offset + i * 2 * n, out = new Float32Array(n)
      for (let k = 0, q = 0; k < n; k++) { q = (q + (bytes[at + k] << 8) + bytes[at + n + k]) & 65535; out[k] = lo + q * step }
      return out
    }
    const weave = (from, size) => {
      const cols = Array.from({ length: size }, (_, i) => column(from + i)), out = new Float32Array(n * size)
      for (let k = 0; k < n; k++) for (let i = 0; i < size; i++) out[k * size + i] = cols[i][k]
      return new THREE.BufferAttribute(out, size)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', weave(0, 3)); g.setAttribute('normal', weave(3, 3)); g.setAttribute('uv', weave(6, 2))
    if (p.ao) g.setAttribute('uv1', weave(8, 2))
    const index = new Uint32Array(p.groups.reduce((s, e) => s + e.count, 0))
    let to = 0
    p.groups.forEach((e, m) => {
      g.addGroup(to, e.count, m)
      for (let k = 0, v = 0; k < e.count; k++) {
        const z = bytes[e.offset + k] | (bytes[e.offset + e.count + k] << 8) | (bytes[e.offset + 2 * e.count + k] << 16)
        v += (z >>> 1) ^ -(z & 1); index[to++] = v
      }
    })
    g.setIndex(new THREE.BufferAttribute(index, 1))
    parts[p.name] = { geometry: g, ao: p.ao, materials: p.groups.map((e) => e.material) }
  }
  return { points: table.points, parts }
}

/** Fine grain as a normal map: `streaks` for brushed metal, otherwise orange peel. */
function grain(streaks) {
  const n = 256, h = new Float32Array(n * n), px = new Uint8Array(n * n * 4)
  const noise = (i, salt) => { const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return s - Math.floor(s) }
  const smooth = (x, y, cell) => {
    const w = n / cell, gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = (x % cell) / cell, fy = (y % cell) / cell
    const at = (i, j) => noise((i % w) + (j % w) * 512, cell)
    return (at(gx, gy) * (1 - fx) + at(gx + 1, gy) * fx) * (1 - fy) + (at(gx, gy + 1) * (1 - fx) + at(gx + 1, gy + 1) * fx) * fy
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
    h[y * n + x] = streaks ? noise(y, 0) * 0.75 + noise(y * 7 + Math.floor(x / 45), 3) * 0.25 : smooth(x, y, 8) * 0.6 + smooth(x, y, 4) * 0.4
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]
    const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4
    px[i] = 127.5 - (127.5 * dx) / l; px[i + 1] = 127.5 + (127.5 * dy) / l; px[i + 2] = 127.5 + 127.5 / l; px[i + 3] = 255
  }
  const t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}

// name: [r, g, b, metal, rough, coat, coat roughness]
const FINISH = {
  body: [0.03, 0.031, 0.036, 0.3, 0.42], door: [0.01, 0.24, 0.29, 0, 0.4, 0.7, 0.12], brushed: [0.52, 0.52, 0.53, 1, 0.42],
  aluminium: [0.56, 0.535, 0.495, 1, 0.46], steel: [0.86, 0.86, 0.87, 1, 0.28], chrome: [0.9, 0.9, 0.91, 1, 0.1], brass: [0.83, 0.62, 0.32, 1, 0.24],
  blackmetal: [0.045, 0.045, 0.05, 0.6, 0.36], platter: [0.82, 0.82, 0.83, 1, 0.26], strobedot: [0.93, 0.93, 0.93, 1, 0.16],
  key: [0.8, 0.785, 0.755, 0.6, 0.36], button: [0.8, 0.785, 0.755, 0.6, 0.36], keyplay: [0.93, 0.29, 0.04, 0, 0.34, 0.5, 0.2],
  plastic: [0.09, 0.09, 0.095, 0, 0.5], cartridge: [0.55, 0.05, 0.04, 0, 0.22, 0.8, 0.1], nose: [0.86, 0.85, 0.82, 0, 0.42], peg: [0.86, 0.85, 0.82, 0, 0.42],
  hub: [0.93, 0.92, 0.89, 0, 0.38], rubber: [0.045, 0.045, 0.048, 0, 0.72], felt: [0.42, 0.17, 0.11, 0, 1], print: [0.86, 0.85, 0.8, 0, 0.6],
  glyph: [0.02, 0.02, 0.022, 0, 0.6], dark: [0.02, 0.02, 0.022, 0, 0.6], ribbon: [0.16, 0.085, 0.05, 0.1, 0.28], liner: [0.24, 0.23, 0.22, 0, 0.6],
  vinyl: [0.02, 0.02, 0.022, 0, 0.3], walnut: [1, 1, 1, 0, 0.42, 0.35, 0.25], led: [0.25, 0.02, 0.015, 0, 0.2], lamp: [0.25, 0.02, 0.015, 0, 0.2],
  smoked: [0.02, 0.02, 0.025, 0, 0.05], tapeglass: [0.2, 0.2, 0.2, 0, 0.05], acrylic: [0.35, 0.38, 0.4, 0, 0.05], shell: [1, 1, 1, 0, 0.34, 0.45, 0.12],
}
const GLASS = { smoked: 0.26, tapeglass: 0.06, acrylic: 0.12 }
const COATED = new Set(['door', 'keyplay', 'cartridge', 'walnut', 'shell'])

/** Hands out one shared material per name; `patch` gets each new one (the portal goes in there). */
export function wardrobe(base, patch) {
  const made = new Map(), peel = grain(false), brushed = grain(true), loader = new THREE.TextureLoader()
  const map = (name, colour) => { const t = loader.load(`${base}/${name}.webp`); t.flipY = false; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }
  const bump = (m, texture, amount, scale, turned) => {
    m.normalMap = texture.clone(); m.normalMap.needsUpdate = true; m.normalMap.repeat.set(scale, scale); if (turned) m.normalMap.rotation = Math.PI / 2
    m.normalScale.set(amount, amount)
  }
  const material = (name, ao) => {
    const key = name + (ao ?? '')
    if (made.has(key)) return made.get(key)
    const [r, g, b, metalness, roughness, clearcoat = 0, clearcoatRoughness = 0] = FINISH[name]
    const m = new (COATED.has(name) ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color: srgb(r, g, b), metalness, roughness })
    if (clearcoat) Object.assign(m, { clearcoat, clearcoatRoughness })
    m.name = name
    if (name === 'body') bump(m, peel, 0.35, 7)
    if (name === 'door') bump(m, peel, 0.16, 9)
    if (name === 'felt') bump(m, peel, 1, 30)
    if (name === 'brushed' || name === 'key') bump(m, brushed, 0.14, 3)
    if (name === 'aluminium') bump(m, brushed, 0.14, 2, true)
    if (GLASS[name]) Object.assign(m, { transparent: true, opacity: GLASS[name], depthWrite: false })
    if (ao) { m.aoMap = map(`ao-${ao}`); m.aoMap.channel = 1 }
    patch(m); made.set(key, m)
    return m
  }
  return { material, map }
}

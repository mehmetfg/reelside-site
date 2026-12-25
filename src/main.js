import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { doorPrint, skins } from './skins.js'
import { loadModel, wardrobe } from './model.js'
import { blend, clamp, ease, isDark, mix, pageColour, REST, T } from './timeline.js'

const BASE = new URL('.', import.meta.url).href.replace(/\/$/, '')
const root = document.documentElement, $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const sections = $$('[data-scene]'), copies = sections.map((s) => s.querySelector('.copy'))
const byId = (id) => skins.find((s) => s.id === id)
const store = { get: (k) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* private window */ } } }

// ---------- what the visitor does ----------
const hero = byId(store.get('reelside-colour')) ?? skins[0]
let picked = null, repaint = 1, before = hero
const mine = { title: store.get('reelside-title') ?? '', shell: store.get('reelside-shell') ?? 'red' }
const drag = { x: 0, y: 0, tx: 0, ty: 0, on: false }
const mouse = { x: 0, y: 0, tx: 0, ty: 0 }

// ---------- scroll ----------
let tops = [], heights = [], view = 1
function measure() {
  view = innerHeight
  tops = sections.map((s) => s.getBoundingClientRect().top + scrollY); heights = sections.map((s) => s.offsetHeight)
}
function place() {
  let i = 0
  while (i < tops.length - 1 && scrollY >= tops[i + 1]) i++
  return i + clamp((scrollY - tops[i]) / heights[i])
}
function words() {
  copies.forEach((e, i) => {
    const s = (scrollY - tops[i]) / view, end = heights[i] / view - 1
    const on = (i ? (sections[i].classList.contains('top') && innerWidth > innerHeight ? ease((s + 0.05) / 0.14) : ease((s + 0.34) / 0.36)) : 1) * (1 - ease((s - end + (i === copies.length - 1 ? 0 : 0.12)) / (i === copies.length - 1 ? 0.2 : 0.34)))
    e.style.opacity = on.toFixed(3); e.style.visibility = on > 0.01 ? 'visible' : 'hidden'
    if (!calm) e.style.transform = `translate3d(0,${((1 - on) * (s < end / 2 ? 34 : -34)).toFixed(1)}px,0)`
  })
}

// ---------- music: a real tape machine takes a moment to reach its speed ----------
const audio = new Audio(); audio.preload = 'none'; audio.src = `${BASE}/aria.m4a`
audio.preservesPitch = audio.webkitPreservesPitch = false
let playing = false, speed = 0, winding = 0
function setPlaying(on) {
  playing = on
  if (on) { audio.playbackRate = 0.5; audio.play().catch(() => { playing = false; label() }) }
  label()
}
function label() { $$('[data-play]').forEach((b) => { b.setAttribute('aria-pressed', playing); b.querySelector('span').textContent = playing ? b.dataset.stop : b.dataset.play }) }
audio.addEventListener('ended', () => setPlaying(false))
$$('[data-play]').forEach((b) => b.addEventListener('click', () => setPlaying(!playing)))
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) setPlaying(false) })

// ---------- the stage ----------
const canvas = $('#stage')
let renderer
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) } catch { /* no WebGL: the page keeps its pictures */ }

async function build() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 40, 1600)
  camera.position.z = 620
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.22
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  let sharpness = Math.min(devicePixelRatio, 2)

  const [model, room] = await Promise.all([loadModel(BASE), new HDRLoader().loadAsync(`${BASE}/room.hdr`), document.fonts.load('700 40px Caveat', 'Aa')])
  room.mapping = THREE.EquirectangularReflectionMapping
  scene.environment = room; scene.environmentIntensity = 1.25
  const P = model.points

  // The portal: whatever lies behind the glass is only seen through the glass.
  const portal = { uOn: { value: 1 }, uInv: { value: new THREE.Matrix4() }, uMid: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2() }, uRound: { value: 7 }, uGlass: { value: 0 } }
  const paint = { uPrintA: { value: null }, uPrintB: { value: null }, uDoorA: { value: new THREE.Color() }, uDoorB: { value: new THREE.Color() }, uAlpha: { value: new THREE.Vector2(1, 1) }, uWipe: { value: 1 } }
  const window1 = { ...portal, uOn: { value: 1 }, uInv: { value: new THREE.Matrix4() }, uMid: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2() }, uRound: { value: 7 } }   // the phone's own glass, for the table inside it
  const patch = (m, seenThrough = portal) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, seenThrough)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vOwn; varying float vFront; varying vec2 vDisc; varying vec3 vRound;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvAt=(modelMatrix*vec4(transformed,1.)).xyz; vOwn=position; vFront=normal.z; vDisc=uv; vRound=(modelViewMatrix*vec4(-position.y,position.x,0.,0.)).xyz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vAt; varying vec3 vOwn; varying float vFront; varying vec2 vDisc; varying vec3 vRound;
        uniform float uOn; uniform mat4 uInv; uniform vec2 uMid; uniform vec2 uHalf; uniform float uRound; uniform float uGlass;
        uniform sampler2D uPrintA; uniform sampler2D uPrintB; uniform vec3 uDoorA; uniform vec3 uDoorB; uniform vec2 uAlpha; uniform float uWipe;`)
        .replace('#include <clipping_planes_fragment>', `if (uOn > .5) {
          vec3 p=(uInv*vec4(vAt,1.)).xyz, e=(uInv*vec4(cameraPosition,1.)).xyz;
          if (p.z < uGlass) { vec2 q=abs(mix(e,p,(uGlass-e.z)/(p.z-e.z)).xy-uMid)-uHalf+uRound; if (length(max(q,0.))+min(max(q.x,q.y),0.) > uRound) discard; }
        }`)
      if (m.name === 'door') {
        Object.assign(s.uniforms, paint)
        s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
          vec2 at=vec2((vOwn.x+1.)/70.,(60.-vOwn.y)/120.); float face=smoothstep(.55,.8,vFront)*step(3.,vOwn.z);
          vec4 pa=texture2D(uPrintA,at), pb=texture2D(uPrintB,at);
          float wet=smoothstep(-.6,.6,vOwn.y-mix(66.,-66.,uWipe)+sin(vOwn.x*.23)*1.6+sin(vOwn.x*.61)*.7);
          vec3 ca=mix(uDoorA,pa.rgb,pa.a*face), cb=mix(uDoorB,pb.rgb,pb.a*face);
          diffuseColor=vec4(mix(ca,cb,wet),mix(max(uAlpha.x,pa.a*face),max(uAlpha.y,pb.a*face),wet));`)
      }
      if (m.name === 'vinyl') s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        float gr=length(vDisc-.5)*2.;
        if (gr>.347 && gr<.985) {
          vec3 t=normalize(vRound), v=normalize(vViewPosition);
          float ta=dot(t,normalize(normalize((viewMatrix*vec4(-.55,.75,.6,0.)).xyz)+v)), tb=dot(t,normalize(normalize((viewMatrix*vec4(.7,.5,.5,0.)).xyz)+v));
          float a=pow(max(0.,1.-ta*ta),60.), b=pow(max(0.,1.-tb*tb),96.);
          outgoingLight+=.30*(.45+3.2*diffuseColor.r)*(a*mix(vec3(1.,.96,.9),.5+.5*cos(6.2831*(vec3(0.,.33,.67)+gr*2.+ta*3.)),.16)+.45*b*vec3(1.,.88,.74));
        }
        #include <opaque_fragment>`)
    }
    m.customProgramCacheKey = () => (m.name === 'door' || m.name === 'vinyl' ? m.name : 'plain')
  }
  const { material, map } = wardrobe(BASE, patch), loose = wardrobe(BASE, () => {}).material   // `loose`: for tapes no glass ever covers
  const group = (parent, ...at) => { const g = new THREE.Group(); g.position.set(...(at.length ? at : [0, 0, 0])); parent.add(g); return g }
  const add = (name, parent, at = [0, 0, 0], own = {}, dye = material) => {
    const p = model.parts[name], m = new THREE.Mesh(p.geometry, p.materials.map((k) => own[k] ?? dye(k, p.ao)))
    m.position.set(...at); m.name = name; m.castShadow = !['door_glass', 'tape_glass', 'lid'].includes(name); m.receiveShadow = true; parent.add(m)
    return m
  }

  // ---------- light and wall ----------
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.7); sun.position.set(-95, 170, 400)
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.5
  Object.assign(sun.shadow.camera, { left: -230, right: 230, top: 190, bottom: -190, near: 60, far: 760 })
  scene.add(sun, sun.target)
  // The soft shadow on the page behind each big thing: a blurred patch, sized every frame.
  const blur = document.createElement('canvas'); blur.width = blur.height = 256
  { const g = blur.getContext('2d'); g.filter = 'blur(22px)'; g.fillRect(64, 64, 128, 128); if (g.getImageData(50, 128, 1, 1).data[3] === 0) { const q = g.createRadialGradient(128, 128, 20, 128, 128, 126); q.addColorStop(0, '#000'); q.addColorStop(1, 'transparent'); g.clearRect(0, 0, 256, 256); g.fillStyle = q; g.fillRect(0, 0, 256, 256) } }
  const soft = new THREE.CanvasTexture(blur), box = new THREE.Box3()
  const shade = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: soft, color: 0, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false })); m.renderOrder = -1; m.position.z = -200; scene.add(m); return m }
  const shades = [shade(), shade(), shade()]
  const drop = (m, on, matrix, x0, y0, z0, x1, y1, z1) => {
    m.visible = on; if (!on) return
    box.min.set(x0, y0, z0); box.max.set(x1, y1, z1); box.applyMatrix4(matrix)
    const w = box.max.x - box.min.x, h = box.max.y - box.min.y, far = 820 / 620
    m.position.set(((box.min.x + box.max.x) / 2 + 9) * far, ((box.min.y + box.max.y) / 2 - 20) * far, -200); m.scale.set(w * far * 1.02, h * far * 1.02, 1)
  }

  // ---------- the machine ----------
  const rig = group(scene), focus = group(rig), machine = group(focus), inner = group(machine)
  const works = group(inner), door = group(inner), deck = group(inner), lid = group(inner)
  const body = add('body', works), led = add('led', works), head = group(works)
  add('headblock', head)
  const rollers = [0, 1].map((i) => { add(`capstan${i}`, works, [P.capstan[0], P.capstan[1 + i], 0]); return add(`pinch${i}`, head, [P.pinch[0], P.pinch[1 + i], P.pinch[3]]) })
  const spindles = [0, 1].map((i) => add('spindle', works, [P.spindle[0], P.spindle[1 + i], P.spindle[3]]))
  const keys = Object.fromEntries(Object.entries(P.keys).map(([k, y]) => [k, add(`key_${k}`, works, [P.keyX, y, P.keyZ])]))
  const doorMesh = add('door', door), doorGlass = add('door_glass', door)
  Object.assign(material('door', 'door'), { transparent: true })

  // ---------- a tape: its plastic is a photograph from the app, its title is written on it ----------
  const photos = Object.fromEntries(await Promise.all(['red', 'blue', 'yellow', 'white', 'clear', 'black', 'chrome', 'metal'].map(async (n) => {
    const i = new Image(); i.src = `${BASE}/tape-${n}.webp`; await i.decode(); return [n, i]
  })))
  const PLASTIC = { red: '#8c0f0d', blue: '#143380', yellow: '#cc9414', white: '#dbdbd9', clear: '#9ea1a3', metal: '#808082' }
  function write(canvas, shell, title) {
    const g = canvas.getContext('2d'); canvas.width = 1000; canvas.height = 620
    g.fillStyle = PLASTIC[shell] ?? '#1c1d20'; g.fillRect(0, 0, 1000, 620); g.drawImage(photos[shell], 0, 0, 1000, 620)
    g.fillStyle = 'rgba(33,36,92,.92)'; g.textAlign = 'center'; g.textBaseline = 'middle'
    let size = 104
    do g.font = `700 ${size}px Caveat`; while (g.measureText(title).width > 730 && (size -= 4) > 30)
    g.fillText(title, 505, 134)
    g.fillStyle = 'rgba(51,43,36,.85)'; g.font = '800 46px "Public Sans", sans-serif'; g.textAlign = 'left'; g.fillText('A', 95, 362)
  }
  function shellOf(shell, title, seated) {
    const canvas = document.createElement('canvas'); write(canvas, shell, title)
    const t = new THREE.CanvasTexture(canvas); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.12 }); m.name = 'shell'; if (seated) patch(m)
    return { m, redo: (s, w) => { write(canvas, s, w); t.needsUpdate = true } }
  }
  const pack = new THREE.LatheGeometry([[0.24, -1.75], [1, -1.75], [1, 1.75], [0.24, 1.75]].map(([x, y]) => new THREE.Vector2(x, y)), 72); pack.rotateX(Math.PI / 2)
  function makeTape(skin, dye = material) {
    const g = new THREE.Group(), own = { shell: skin }
    const shell = add('tape_shell', g, undefined, own, dye), glass = add('tape_glass', g, undefined, own, dye), liner = add('tape_liner', g, undefined, own, dye), run = add('tape_run', g, undefined, own, dye)
    const packs = [0, 1].map((i) => { const m = new THREE.Mesh(pack, dye('ribbon')); m.position.set(P.hubX[i], P.hubY, 0); g.add(m); return m })
    const hubs = [0, 1].map((i) => add('tape_hub', g, [P.hubX[i], P.hubY, 0], own, dye))
    scene.add(g)
    const wind = (f) => { [1 - f, f].forEach((v, i) => { const r = Math.sqrt(44 + v * 380); packs[i].scale.set(r, r, 1) }) }
    wind(0.3)
    return { g, shell, glass, liner, run, packs, hubs, wind }
  }
  const starter = shellOf('clear', 'Goldberg Aria', true), own = shellOf(mine.shell, mine.title || 'Sunday Morning', true)
  const tape = makeTape(starter.m)
  const flock = calm ? [] : [
    // shell, title, x (part of the view), depth, first and last moment
    ['yellow', 'Slow Songs', -0.44, -85, 1.6, 2.5], ['black', 'Garage 1987', -0.36, -70, 2.0, 2.75], ['blue', 'Oboe Adagio', -0.47, 40, 2.3, 2.95],
    ['blue', 'Road Trip', 0.3, -40, 1.64, 2.06], ['white', 'Rain', 0.14, -90, 1.7, 2.12], ['red', 'For Sunday', 0.44, 10, 1.62, 2.1], ['chrome', 'Late Radio', 0.22, 50, 1.66, 2.04],
    ['yellow', 'Summer, Side B', 0.33, -60, 2.6, 3.02], ['clear', 'Mozart Mix', 0.12, -90, 2.66, 3.06], ['metal', 'Side by Side', 0.45, 20, 2.62, 3.08], ['red', 'Kitchen Tapes', 0.24, -90, 2.7, 3.1],
  ].map(([s, t, x, z, from, to], i) => ({ ...makeTape(shellOf(s, t).m, loose), x, z, from, to, turn: i * 2.1 }))

  // ---------- the record player ----------
  add('deck', deck); const lamp = add('strobe', deck), platter = add('platter', deck, [P.platter[0], P.platter[1], 0])
  const disc = add('record', deck, [P.platter[0], P.platter[1], P.recordZ]), arm = group(deck, ...P.arm), tilt = group(arm); add('arm', tilt)
  const cue = add('cue', deck, [6.5, 46, P.top]); add('knob', deck, [24.5, 48.2, P.top]).rotation.z = -0.6
  const buttons = Object.fromEntries([['btn_33', 35.6], ['btn_45', 42.4], ['btn_start', 54]].map(([n, x]) => [n, add(n, deck, [x, 48.2, P.top])]))
  add('lid', lid); add('lid_metal', lid)
  {
    const c = document.createElement('canvas'), n = (c.width = c.height = 1024), g = c.getContext('2d'); let r = 0.962 * 512, loud = 0.5
    const ring = (q, w, v) => { g.strokeStyle = `rgb(${v * 255},${v * 255},${v * 255})`; g.lineWidth = w; g.beginPath(); g.arc(512, 512, q, 0, 7); g.stroke() }
    g.fillStyle = '#080808'; g.fillRect(0, 0, n, n)
    for (; r > 0.455 * 512; r -= 1.2) { loud = clamp(loud + (Math.random() - 0.5) * 0.35); ring(r, 1.2, 0.035 + 0.16 * loud * Math.random()) }
    const l = 0.335 * 512
    g.save(); g.beginPath(); g.arc(512, 512, l, 0, 7); g.clip(); g.fillStyle = '#ede6d1'; g.fillRect(0, 0, n, n); g.fillStyle = '#d9592b'; g.fillRect(0, 512 + l * 0.22, n, l)
    g.fillStyle = '#21245c'; g.textAlign = 'center'; g.font = '700 62px Caveat'; g.fillText('Goldberg Aria', 512, 512 - l * 0.42)
    g.fillStyle = '#fff'; g.font = '800 20px "Public Sans"'; g.fillText('REELSIDE', 512, 512 + l * 0.52); g.fillStyle = '#29211a'; g.fillText('33⅓', 512 - l * 0.62, 518); g.fillText('A', 512 + l * 0.62, 518)
    g.restore(); g.fillStyle = '#030303'; g.beginPath(); g.arc(512, 512, 12, 0, 7); g.fill()
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
    const m = material('vinyl'); m.map = t; m.color.set(0xffffff)
  }
  const wood = map('wood', true); wood.wrapS = wood.wrapT = THREE.MirroredRepeatWrapping; wood.repeat.set(0.75, 0.75)
  const reach = (r) => { const x = P.platter[0] - P.arm[0], y = P.platter[1] - P.arm[1], d = Math.hypot(x, y), l = 54.2; return Math.atan2(y, x) + Math.acos(clamp((d * d + l * l - r * r) / (2 * d * l), -1, 1)) + 0.0192 }

  // ---------- phones ----------
  const plate = (x0, y0, x1, y1, r) => { const s = new THREE.Shape(); s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1); s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0); return s }
  const ringed = (o, w, r) => { const s = plate(o[0] - w, o[1] - w, o[2] + w, o[3] + w, r + w); s.holes.push(plate(...o, r)); return s }
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9b4ab, metalness: 1, roughness: 0.28 }), black = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.25 })
  const solid = (geometry, m, parent, z = 0) => { const o = new THREE.Mesh(geometry, m); o.position.z = z; o.castShadow = true; parent.add(o); return o }
  const edge = (o, w, r, deep, z, parent) => solid(new THREE.ExtrudeGeometry(ringed(o, w, r), { depth: deep - 1.6, bevelThickness: 0.8, bevelSize: 0.8, bevelOffset: -0.8, bevelSegments: 5, curveSegments: 24 }), metal, parent, z - deep + 0.8)
  const phone = group(focus), glass = { w: 35.2, h: 76.5, r: 11.5 }
  {
    const o = [-glass.w, -glass.h, glass.w, glass.h]
    edge([o[0] - 1.6, o[1] - 1.6, o[2] + 1.6, o[3] + 1.6], 1.9, glass.r + 1.6, 8.4, 0.6, phone)
    solid(new THREE.ShapeGeometry(ringed(o, 1.8, glass.r), 24), black, phone, 0)
    for (const [x, y, h] of [[-39, 34, 9], [-39, 18, 9], [-39, 50, 5], [39, 26, 14]]) { const b = solid(new THREE.CapsuleGeometry(1, h, 4, 10), metal, phone, -3.4); b.position.x = x; b.position.y = y }
  }
  const table = new THREE.Mesh(new THREE.PlaneGeometry(150, 210), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5, color: 0xb0a8a0 })); table.position.z = -21; table.receiveShadow = true; window1.uHalf.value.set(glass.w, glass.h); window1.uRound.value = glass.r * 0.8; patch(table.material, window1); phone.add(table)
  const uiCanvas = document.createElement('canvas'); uiCanvas.width = 704; uiCanvas.height = 1530
  const uiTexture = new THREE.CanvasTexture(uiCanvas); uiTexture.colorSpace = THREE.SRGBColorSpace
  function drawScreen(title) {
    const g = uiCanvas.getContext('2d'); g.clearRect(0, 0, 704, 1530); g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillStyle = '#000'; g.beginPath(); g.roundRect(247, 34, 210, 60, 30); g.fill()
    g.fillStyle = '#fff'; g.font = '700 32px "Public Sans"'; g.fillText('9:41', 128, 66)
    g.beginPath(); g.roundRect(545, 52, 52, 26, 8); g.fill(); [0, 1, 2, 3].forEach((i) => g.fillRect(490 + i * 11, 74 - i * 6, 7, 6 + i * 6))
    g.font = '600 30px "Public Sans"'; g.fillText(title, 352, 172)
    for (let i = 0; i < 5; i++) {
      const x = 152 + i * 100, y = 1405; g.fillStyle = 'rgba(255,245,230,.16)'; g.beginPath(); g.arc(x, y, 38, 0, 7); g.fill()
      g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 3.2; g.lineCap = 'round'; g.beginPath()
      if (i === 0) for (const k of [-12, -3, 6]) g.rect(x + k, y - 12, 7, 24)
      if (i === 1) { g.arc(x, y, 14, 0, 7); g.moveTo(x + 5, y); g.arc(x, y, 5, 0, 7) }
      if (i === 2) { g.arc(x, y, 14, 0.6, 6.1); for (const [a, b] of [[-6, -4], [2, -7], [-5, 5]]) { g.moveTo(x + a + 1.5, y + b); g.arc(x + a, y + b, 1.5, 0, 7) } }
      if (i === 3) { g.moveTo(x - 13, y - 6); g.lineTo(x + 13, y - 6); g.lineTo(x + 7, y - 12); g.moveTo(x + 13, y + 6); g.lineTo(x - 13, y + 6); g.lineTo(x - 7, y + 12) }
      if (i === 4) for (const k of [-10, 0, 10]) { g.moveTo(x + k + 1, y); g.arc(x + k, y, 1.5, 0, 7) }
      g.stroke()
    }
    uiTexture.needsUpdate = true
  }
  drawScreen('Goldberg Aria')
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2 * glass.w, 2 * glass.h), new THREE.MeshBasicMaterial({ map: uiTexture, transparent: true, depthWrite: false, toneMapped: false })); screen.position.z = 0.1; phone.add(screen)
  const shine = new THREE.Mesh(new THREE.ShapeGeometry(plate(-glass.w, -glass.h, glass.w, glass.h, glass.r), 24), new THREE.MeshStandardMaterial({ color: 0, roughness: 0.04, transparent: true, opacity: 0.1, depthWrite: false })); shine.position.z = 0.2; phone.add(shine)

  // iPhone Duo: one half round the works, one half round the door.
  const base = group(inner), cover = group(door), half = [-0.5, -60, 83.5, 60]
  edge(half, 1.8, 7, 6.4, -0.3, base); edge(half, 1.8, 7, 6.2, 6.6, cover)
  solid(new THREE.CylinderGeometry(2.6, 2.6, 118, 28), metal, base, 0).position.x = -2.4
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshBasicMaterial({ color: 0x0b0a0a })); floor.position.set(41.5, 0, -64); patch(floor.material); base.add(floor)
  // While the two halves are on their way they are a phone with its screens off; the outer glass clears as it closes.
  const slab = new THREE.ShapeGeometry(plate(-0.5, -60, 83.5, 60, 6.5), 20)
  const backing = solid(slab, new THREE.MeshStandardMaterial({ color: 0x141416, metalness: 0.4, roughness: 0.32 }), base, -6.4); backing.castShadow = false
  const asleep = solid(slab, new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.08, transparent: true, depthWrite: false }), cover, 6.7); asleep.castShadow = false
  const leaf = new THREE.ShapeGeometry(plate(0, -59.6, 83, 59.6, 6.5), 20)
  { const at = leaf.attributes.position, uv = leaf.attributes.uv; for (let i = 0; i < at.count; i++) uv.setXY(i, 1 - at.getX(i) / 83, (at.getY(i) + 59.6) / 119.2) }
  const upright = leaf.clone()
  { const at = upright.attributes.position, uv = upright.attributes.uv; for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getY(i) + 59.6) / 119.2, at.getX(i) / 83) }
  const page = (name, geometry, z) => { const t = map(name, true); t.flipY = true; const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, transparent: true, toneMapped: false })); m.position.z = z; cover.add(m); return m }
  const rack = page('page-rack', leaf, -0.25), covers = page('page-covers', upright, -0.35)
  const seal = solid(new THREE.ShapeGeometry(plate(0, -59.6, 83, 59.6, 6.5), 20), new THREE.MeshBasicMaterial({ color: 0x0a0a0b, side: THREE.BackSide }), cover, -0.15); seal.castShadow = false

  // ---------- colours ----------
  const prints = new Map(), hex = (v) => new THREE.Color(v)
  const printOf = (s) => { if (!prints.has(s.id)) { const t = new THREE.CanvasTexture(doorPrint(s)); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; prints.set(s.id, t) } return prints.get(s.id) }
  skins.forEach((s) => renderer.initTexture(printOf(s)))
  const last = skins.at(-1), order = [hero, ...skins.filter((s) => s !== hero && s !== last), ...(hero === last ? [] : [last])]
  function skinAt(c) {
    if (picked) return [before, picked, repaint]
    if (c > 8.35) return [hero, hero, 1]
    const k = clamp((c - 5.08) / 0.73) * (order.length - 1), i = Math.min(Math.floor(k), order.length - 2)
    return [order[i], order[i + 1], ease((k - i - 0.2) / 0.65)]
  }
  const tint = { body: material('body', 'body'), keyplay: material('keyplay'), key: material('key'), button: material('button'), plate: material('aluminium', 'deck'), plinth: material('walnut', 'deck') }
  let dressed = ''
  function dress([a, b, w]) {
    const key = `${a.id}${b.id}${w.toFixed(3)}`; if (key === dressed) return; dressed = key
    paint.uPrintA.value = printOf(a); paint.uPrintB.value = printOf(b); paint.uDoorA.value.set(a.door); paint.uDoorB.value.set(b.door); paint.uWipe.value = w
    paint.uAlpha.value.set(a.clear ? 0.2 : 1, b.clear ? 0.2 : 1)
    const clear = (w > 0.5 ? b : a).clear; material('door', 'door').depthWrite = !clear; doorMesh.castShadow = !clear
    material('door', 'door').metalness = 0.55 * mix(a.flake ?? 0, b.flake ?? 0, w)
    const to = (m, k) => m.color.lerpColors(hex(a[k]), hex(b[k]), w)
    to(tint.body, 'body'); to(tint.keyplay, 'play'); to(tint.key, 'keys'); to(tint.button, 'keys'); to(tint.plate, 'plate')
    const s = w > 0.5 ? b : a, painted = s.plinth !== undefined
    if (painted === !!tint.plinth.map) { tint.plinth.map = painted ? null : wood; tint.plinth.needsUpdate = true }
    tint.plinth.color.set(painted ? s.plinth : 0xffffff); tint.plinth.roughness = painted ? 0.28 : 0.42
    const at = (w > 0.5 ? b : a).id; $$('[data-colour]').forEach((e) => e.setAttribute('aria-pressed', e.dataset.colour === at)); $('#colour-name').textContent = s.name
  }

  // ---------- size ----------
  let W = 1, H = 263, wide = true
  function resize() {
    const w = innerWidth, h = canvas.clientHeight; wide = w / h > 0.95
    renderer.setPixelRatio(sharpness); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); W = H * camera.aspect; measure()
  }
  addEventListener('resize', resize); resize()
  new ResizeObserver(measure).observe(document.body)

  // ---------- one frame ----------
  const seat = new THREE.Object3D(), free = new THREE.Object3D(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), size = new THREE.Vector3(), PORTRAIT = W / H < 0.95
  works.add(seat); scene.add(free)
  let reel = 0, spin = 0, ownTape = false, shown = ''
  const throughAny = (c, out) => (c < 4 || c > 8.5) && out < 0.6
  function pose(c, now, dt) {
    const e = T.apart(c), out = T.out(c), gone = T.phone(c), open = T.door(c), duo = T.duo(c), table3 = T.deck(c) > -70 && c > 6.64 && c < 8.3
    const breathe = calm ? 0 : Math.sin(now * 0.7) * 0.012
    // On a tall screen the machine stands above the words, on a wide one beside them.
    const small = wide ? Math.min(1, W / 380) : Math.min(W / 128, 0.98)
    const fit = wide ? 1 : c > 5.95 && c < 7.2 ? 0.52 : c > 4 && c < 5.05 ? 0.66 : c > 2.95 && c < 3.95 ? 0.42 : c > 0.1 && c < 0.8 ? 0.47 : 0.6
    pose.fit = calm || !pose.fit ? fit : mix(pose.fit, fit, 1 - Math.exp(-dt * 5))
    rig.position.set(wide ? T.x(c) * W : 0, wide ? T.y(c) * H : H * (0.17 + 0.02 * Math.sin(c)), 0)
    rig.scale.setScalar(T.s(c) * (wide ? small : small * pose.fit * 1.15))
    rig.rotation.set(T.rx(c) + drag.y + mouse.y * 0.05 + breathe, T.ry(c) * (wide ? 1 : 0.8) + drag.x + mouse.x * 0.09 + breathe, 0)
    focus.position.set(-T.fx(c), -T.fy(c) - T.leave(c) * (c < 8.45 ? 260 : 0), -36 * e)

    phone.visible = gone < 0.999
    phone.position.set(0, -gone * 210, -gone * 160); phone.rotation.x = gone * -1.1
    const inPhone = c < 4 || c > 8.5
    machine.visible = c < 8.3 || c > 8.5
    machine.scale.setScalar(inPhone ? mix(0.76, 1, out) : 1)
    machine.position.set(0, 0, inPhone ? mix(-6.2, 34, out) * (1 - ease((c - 3.9) / 0.2) * (c < 4.2 ? 1 : 0)) : mix(34, 0, ease((c - 3.98) / 0.2)))
    if (c > 8.5) { machine.position.y = phone.position.y; machine.position.z += phone.position.z; machine.rotation.x = phone.rotation.x } else machine.rotation.x = 0
    machine.rotation.z = T.turn(c) * (c < 8.4 ? 1 : 0)
    inner.position.x = c > 8.4 ? -41.5 : T.centre(c)

    // The door, the works, the parts laid out in the air.
    door.rotation.y = -open; door.position.z = 104 * e; doorGlass.position.z = 24 * e
    works.visible = c < 6.68 || c > 8.4; works.position.z = c > 8.4 ? 0 : T.works(c)
    body.position.z = -34 * e
    const on = playing || c > 8.4 ? Math.max(T.head(c), playing && open < 0.1 ? 1 : 0) : T.head(c), down = Math.max(T.press(c), playing ? 1 : 0)
    head.position.set(3.4 * (1 - on) + 14 * e, 0, 16 * e)
    for (const [k, m] of Object.entries(keys)) m.position.z = P.keyZ - (k === 'play' ? 2.3 * down : 0) + 34 * e
    led.position.z = 34 * e; led.material[0].emissive.setRGB(1, 0.1, 0.05); led.material[0].emissiveIntensity = down * (1.8 + (playing ? Math.sin(now * 9) * 0.5 : 0))
    const moving = playing ? speed : calm ? 0 : Math.max(T.head(c), c < 1 ? 0.6 : 0)
    reel -= dt * moving * 1.5; const angle = reel - (calm ? 0 : c * 9)
    spindles.forEach((s) => { s.rotation.z = angle; s.position.z = P.spindle[3] + 12 * e })
    rollers.forEach((r) => (r.rotation.z = -angle * 3))

    // iPhone Duo closes round the machine, opens, stands up, and lets go.
    base.visible = cover.visible = duo < 0.999
    const early = c < 6.6
    base.position.set(early ? duo * W * 0.9 : 0, 0, early ? 0 : -duo * 260); floor.visible = !early && c < 7.055
    cover.position.set(early ? -duo * W * 0.9 : duo * 120, 0, early ? 0 : duo * 240)
    backing.visible = asleep.visible = early && duo > 0.004; asleep.material.opacity = 0.96 * ease(duo / 0.3)
    const pages = open > 0.05
    rack.visible = seal.visible = pages; covers.visible = pages && T.covers(c) > 0.01; covers.material.opacity = T.covers(c)
    doorMesh.visible = doorGlass.visible = c < 6.67 || c > 8.4
    deck.visible = table3; deck.position.z = Math.min(0, T.deck(c)) * (c > 7.9 ? 0 : 1)
    lid.visible = table3 && T.lid(c) > 0.01; lid.rotation.y = -mix(2.6, 1.75, T.lid(c)); lid.position.z = -2

    // Motor, arm, needle.
    const motor = playing ? speed : calm ? 0 : ease((c - 7.2) / 0.08)
    spin -= dt * motor * 2 * Math.PI * (33.33 / 60); platter.rotation.z = disc.rotation.z = spin - (calm ? 0 : c * 5)
    arm.rotation.z = mix(0.135, reach(P.recordR * mix(0.962, 0.8, clamp((c - 7.55) / 0.5))), T.arm(c)); tilt.rotation.y = -0.045 * T.armUp(c); cue.rotation.y = -0.35 * T.armUp(c)
    lamp.material[0].emissive.setRGB(1, 0.22, 0.05); lamp.material[0].emissiveIntensity = motor * 2.4
    buttons.btn_33.position.z = P.top - 0.8; buttons.btn_start.position.z = P.top - 0.8 * ease((c - 7.17) / 0.04) * (1 - ease((c - 7.24) / 0.04))

    // The tape: seated in the machine, or on its way.
    const mineNow = c > 2.02
    if (mineNow !== ownTape) { ownTape = mineNow; tape.shell.material = [mineNow ? own.m : starter.m] }
    const title = mineNow ? mine.title || 'Sunday Morning' : 'Goldberg Aria'; if (title !== shown) { shown = title; drawScreen(title) }
    seat.position.set(P.tape[0] - 1.5 * clamp(T.tapeUp(c) / 26), P.tape[1], P.tape[2] + T.tapeUp(c) + 52 * e); seat.rotation.z = Math.PI / 2
    rig.updateMatrixWorld(true); seat.matrixWorld.decompose(pos, quat, size)
    const u = T.tapeIn(c)
    if (c > 7.4) {
      const m = T.mine(c), s = wide ? 1.75 * small : Math.min(W / 104, 1.25)
      free.position.set(wide ? W * 0.19 : 0, mix(H * 0.9, wide ? 4 : H * 0.2, m) + breathe * 120, 60); free.rotation.set(-0.12 + (calm ? 0 : Math.sin((c - 8.1) * 4) * 0.12) + drag.y + mouse.y * 0.12 + (1 - m) * 2, -0.3 + drag.x + mouse.x * 0.2 + (1 - m) * 1.4 + (c - 8.1) * 0.62, -0.07 + (1 - m) * 0.8); free.scale.setScalar(s)
    } else {
      const up = c > 2.02
      free.position.set(rig.position.x + (up ? 30 : -20), (up ? 0.85 : -0.85) * H + (wide ? 0 : 20), 90); free.rotation.set(up ? 1.9 : -1.7, up ? 0.9 : -0.8, up ? 2.6 : 0.4); free.scale.setScalar(rig.scale.x * 0.9)
    }
    free.updateMatrixWorld()
    tape.g.position.lerpVectors(free.position, pos, u); tape.g.quaternion.copy(free.quaternion).slerp(quat, u); tape.g.scale.setScalar(mix(free.scale.x, size.x, u))
    tape.g.visible = c < 6.68 || c > 7.76
    tape.shell.position.z = 12 * e; tape.glass.position.z = 24 * e; tape.liner.position.z = 2 * e; tape.run.position.z = -6 * e
    tape.hubs.forEach((h, i) => { h.position.z = -16 * e; h.rotation.z = angle; tape.packs[i].position.z = -16 * e })
    tape.wind(clamp(0.25 + c * 0.05))

    // The others fall past.
    for (const f of flock) {
      const t = (c - f.from) / (f.to - f.from), show = t > 0 && t < 1; f.g.visible = show; if (!show) continue
      f.g.position.set(f.x * W * (wide ? 1 : 1.1), mix(0.82, -0.82, t) * H, f.z); f.g.rotation.set(Math.sin(f.turn) * 0.5 + (t - 0.5) * 1.1, Math.sin(f.turn * 1.7) * 0.5 + (0.5 - t) * 0.9, f.turn + t * 1.6); f.g.scale.setScalar(wide ? 0.95 : 0.6)
    }

    drop(shades[0], phone.visible, phone.matrixWorld, -37, -78, -8, 37, 78, 0)
    drop(shades[1], machine.visible && !throughAny(c, out) && c < 8.3, inner.matrixWorld, duo < 0.5 ? Math.min(-1, 83 * Math.cos(open)) : -1, -60, -24 - 30 * e, 84, 60, 6 + 90 * e)
    drop(shades[2], c > 7.76 && u < 0.6, tape.g.matrixWorld, -45, -28, -5, 45, 28, 5)

    // Which glass are we looking through?
    const throughPhone = phone.visible && inPhone && out < 0.5, throughDuo = c > 6.19 && c < 7.06
    portal.uOn.value = throughPhone || throughDuo ? 1 : 0
    window1.uInv.value.copy(phone.matrixWorld).invert()
    if (throughPhone) { portal.uInv.value.copy(phone.matrixWorld).invert(); portal.uMid.value.set(0, 0); portal.uHalf.value.set(glass.w, glass.h); portal.uRound.value = glass.r * 0.8 }
    if (throughDuo) { portal.uInv.value.copy(inner.matrixWorld).invert(); portal.uMid.value.set(41.5, 0); portal.uHalf.value.set(42, 60); portal.uRound.value = 5.5 }
  }

  // ---------- hands ----------
  const ray = new THREE.Raycaster(), point = new THREE.Vector2(); let from = null
  const pressable = [keys.play, keys.stop, buttons.btn_start]
  const hit = (ev) => { point.set((ev.clientX / innerWidth) * 2 - 1, 1 - (ev.clientY / canvas.clientHeight) * 2); ray.setFromCamera(point, camera); const h = ray.intersectObjects(pressable.filter((o) => { let p = o; while (p) { if (!p.visible) return false; p = p.parent } return true }), false)[0]; return h?.object }
  const free4 = (ev) => !ev.target.closest('a,button,input,label,footer')
  addEventListener('pointerdown', (ev) => { if (free4(ev)) { from = { x: ev.clientX, y: ev.clientY, moved: false }; drag.on = ev.pointerType === 'mouse' } })
  addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'mouse') { mouse.tx = (ev.clientX / innerWidth) * 2 - 1; mouse.ty = (ev.clientY / innerHeight) * 2 - 1; root.style.cursor = !from && free4(ev) && hit(ev) ? 'pointer' : '' }
    if (!from) return
    const dx = ev.clientX - from.x, dy = ev.clientY - from.y; if (Math.hypot(dx, dy) > 6) from.moved = true
    drag.on = true; drag.tx = clamp(dx / 260, -1.1, 1.1); drag.ty = ev.pointerType === 'mouse' ? clamp(dy / 320, -0.6, 0.6) : 0
  })
  const release = (ev) => { if (from && !from.moved && ev.type === 'pointerup') { const o = hit(ev); if (o) setPlaying(o === keys.stop ? false : !playing) } from = null; drag.on = false; drag.tx = drag.ty = 0 }
  addEventListener('pointerup', release); addEventListener('pointercancel', release)

  // ---------- colour and title controls ----------
  $$('[data-colour]').forEach((b) => b.addEventListener('click', () => {
    const s = byId(b.dataset.colour), now = skinAt(current); before = now[2] > 0.5 ? now[1] : now[0]; picked = s; repaint = 0; store.set('reelside-colour', s.id)
  }))
  const rewrite = () => { own.redo(mine.shell, mine.title || 'Sunday Morning'); shown = ''; store.set('reelside-title', mine.title); store.set('reelside-shell', mine.shell) }
  const field = $('#tape-title'); field.value = mine.title
  field.addEventListener('input', () => { mine.title = field.value.trim(); rewrite() })
  $$('[data-shell]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.shell === mine.shell); b.addEventListener('click', () => { mine.shell = b.dataset.shell; $$('[data-shell]').forEach((o) => o.setAttribute('aria-pressed', o === b)); rewrite() }) })

  // ---------- run ----------
  let current = place(), then = performance.now(), slow = 0, frames = 0, dark = null
  const clear = new THREE.Color()
  function frame(ms) {
    requestAnimationFrame(frame)
    const dt = Math.min((ms - then) / 1000, 0.05), raw = ms - then; then = ms
    if (document.hidden || scrollY > tops.at(-1) + heights.at(-1)) return
    const goal = calm ? REST[Math.min(9, Math.floor(place() + 0.25))] : place(), last = current
    current = calm || Math.abs(goal - current) > 2.5 ? goal : mix(current, goal, 1 - Math.exp(-dt * 7.5))
    winding = mix(winding, clamp((current - last) / Math.max(dt, 0.008), -2, 2), 1 - Math.exp(-dt * 8))
    speed = mix(speed, playing ? 1 : 0, 1 - Math.exp(-dt * (playing ? 2.6 : 5)))
    if (!audio.paused) { if (!playing && speed < 0.12) audio.pause(); else audio.playbackRate = clamp(mix(0.45, 1, speed) * (1 + winding * 0.22), 0.3, 1.8); audio.volume = clamp(speed * 1.2) }
    if (repaint < 1) repaint = Math.min(1, repaint + dt / 0.7)
    const k = 1 - Math.exp(-dt * (drag.on ? 14 : 4)); drag.x = mix(drag.x, drag.tx, k); drag.y = mix(drag.y, drag.ty, k)
    if (!calm) { const q = 1 - Math.exp(-dt * 4); mouse.x = mix(mouse.x, mouse.tx, q); mouse.y = mix(mouse.y, mouse.ty, q) }
    words()
    canvas.style.transform = `translateY(${Math.min(0, tops.at(-1) + heights.at(-1) - view - scrollY)}px)`
    const [a, b, w] = skinAt(current); dress([a, b, picked ? ease(w) : w])
    const back = pageColour(current, `#${blend(a.page, b.page, picked ? ease(w) : w).map((v) => v.toString(16).padStart(2, '0')).join('')}`)
    clear.setRGB(...back.map((v) => v / 255), THREE.SRGBColorSpace); renderer.setClearColor(clear); root.style.setProperty('--page', `rgb(${back})`)
    if (isDark(back) !== dark) { dark = isDark(back); root.dataset.ink = dark ? 'light' : 'dark' }
    shades.forEach((m) => (m.material.opacity = dark ? 0.5 : 0.3))
    pose(current, ms / 1000, dt); renderer.render(scene, camera)
    // A slow device gets fewer pixels, not fewer frames.
    if (++frames > 30 && raw < 200) { slow = mix(slow, raw, 0.04); if (slow > 27 && sharpness > 1 && frames > 90) { sharpness = Math.max(1, sharpness - 0.35); frames = 31; slow = 16; resize() } }
  }
  pose(current, 0, 0.016); await renderer.compileAsync(scene, camera)
  root.classList.add('ready'); requestAnimationFrame(frame)
  if (location.hash === '#debug') window.__stage = { at: () => current, renderer, scene, T, sharp: () => sharpness, slow: () => slow }
}

measure(); words(); label()
addEventListener('scroll', () => { if (!root.classList.contains('ready')) words() }, { passive: true })
if (renderer) build().catch((e) => { console.error(e); root.classList.add('flat') })
else root.classList.add('flat')

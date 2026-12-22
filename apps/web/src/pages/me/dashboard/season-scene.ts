import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three'
import { assignLanes } from '@/data/rider-dashboard.ts'

// The season as a road through a contour-line landscape (three.js, TODO 13.12).
// Distance along the road is time, true to scale; each event is a light on the
// road at its date with a pole up to its label, and a small rider stands at
// today. The labels are ordinary HTML buttons that this scene only moves, so
// they stay sharp and work with the keyboard and screen readers.
//
// It draws only while something moves.

export interface SceneEvent {
  id: string
  /** Days from the start of the road; `end` is exclusive. */
  start: number
  end: number
  camp: boolean
  mandatory: boolean
  past: boolean
}

export interface SceneData {
  days: number
  /** Middle of today, in days from the start. */
  today?: number
  events: SceneEvent[]
  months: { key: string; day: number }[]
  weeks: number[]
  gaps: { key: string; from: number; to: number }[]
}

export interface SceneCallbacks {
  onSelect: (id: string) => void
  onZoom: (zoom: number) => void
}

export interface SeasonScene {
  setData: (data: SceneData) => void
  select: (id: string | undefined) => void
  hover: (id: string | undefined) => void
  reveal: (id: string) => void
  zoomBy: (factor: number) => void
  reset: () => void
  dispose: () => void
}

export const MAX_ZOOM = 9

const DAY = 0.1 // world units per day
const FOV = 30
const PITCH = (11 * Math.PI) / 180
/** The road sits this share of the view below its middle. */
const DROP = 0.1
const ROAD = 0.55 // half width
const LANES = 4
const POLE = 40 // px, shortest pole
const LANE = 50 // px between label lanes
const WEEKS_FROM = 9 // px per day

const AMBER = 0xffb629
const VIOLET = 0xb3a9f5
const WHITE = 0xffffff

// The landscape ------------------------------------------------------------------------

const roadY = (x: number) => 0.22 * Math.sin(x * 0.5 + 0.6) + 0.1 * Math.sin(x * 1.05 + 2)
const roadZ = (x: number) => 0.4 * Math.sin(x * 0.36 + 0.4)

function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}

function noise(x: number, z: number) {
  const [xi, zi] = [Math.floor(x), Math.floor(z)]
  const [xf, zf] = [x - xi, z - zi]
  const [u, v] = [xf * xf * (3 - 2 * xf), zf * zf * (3 - 2 * zf)]
  const a = hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u
  const b = hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u
  return a * (1 - v) + b * v
}

/** Flat beside the road, falling away in front, rising to mountains behind. */
function groundY(x: number, z: number) {
  const off = z - roadZ(x)
  const away = Math.max(0, Math.abs(off) - ROAD)
  const near = Math.min(1, away / 3)
  const back = Math.max(0, -off - 3)
  const hills = (noise(x * 0.45, z * 0.45) - 0.35) * 0.9 * near
  const peaks =
    Math.min(1, back / 22) ** 1.4 *
    (3 + 7 * noise(x * 0.13 + 9, z * 0.13) ** 1.3 + 1.2 * noise(x * 0.5, z * 0.5))
  return roadY(x) - 0.03 + hills * (off > 0 ? 0.35 : 1) + peaks - (off > 0 ? away * 0.13 : 0)
}

const rgb = (hex: number) =>
  `vec3(${[hex >> 16, (hex >> 8) & 255, hex & 255].map((c) => (c / 255).toFixed(4)).join(', ')})`

function groundMaterial() {
  return new ShaderMaterial({
    uniforms: { fogNear: { value: 1 }, fogFar: { value: 2 } },
    vertexShader: `
      varying vec3 vWorld; varying vec3 vNormalW; varying float vDepth;
      void main() {
        vWorld = position; vNormalW = normal;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    // Colours are written as they appear on screen, so no colour space conversion.
    fragmentShader: `
      uniform float fogNear; uniform float fogFar;
      varying vec3 vWorld; varying vec3 vNormalW; varying float vDepth;
      void main() {
        vec3 n = normalize(vNormalW);
        float light = clamp(dot(n, normalize(vec3(0.55, 0.6, 0.35))), 0.0, 1.0);
        vec3 color = mix(${rgb(0x15122a)}, ${rgb(0x3a3168)}, light * 0.75);
        float h = vWorld.y / 0.32;
        float w = fwidth(h);
        float line = 1.0 - min(abs(fract(h - 0.5) - 0.5) / max(w, 0.0001), 1.0);
        line *= 1.0 - smoothstep(0.25, 0.7, w);
        color = mix(color, ${rgb(0x9a8cf2)}, line * 0.38);
        float fog = smoothstep(fogNear, fogFar, vDepth);
        gl_FragColor = vec4(mix(color, ${rgb(0x4b3d86)}, fog * 0.85), 1.0);
      }`,
  })
}

/** A strip of road from one day to another, `lift` above the ground. */
function ribbon(from: number, to: number, half: number, lift: number, offset = 0) {
  const steps = Math.max(2, Math.ceil((to - from) * 2))
  const points: number[] = []
  const index: number[] = []
  for (let i = 0; i <= steps; i++) {
    const x = (from + ((to - from) * i) / steps) * DAY
    points.push(x, roadY(x) + lift, roadZ(x) + offset - half)
    points.push(x, roadY(x) + lift, roadZ(x) + offset + half)
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setIndex(index)
  return g
}

function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')
  if (c) {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,255,255,0.9)')
    g.addColorStop(0.25, 'rgba(255,255,255,0.35)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  }
  return new CanvasTexture(canvas)
}

/** A small rider on a bike, facing along the road; her wheels touch y = 0. */
function makeRider(material: Material) {
  const rider = new Group()
  const limb = (a: [number, number], b: [number, number], r: number) => {
    const [from, to] = [new Vector3(...a, 0), new Vector3(...b, 0)]
    const mesh = new Mesh(new CylinderGeometry(r, r, from.distanceTo(to), 8), material)
    mesh.position.copy(from).lerp(to, 0.5)
    mesh.quaternion.copy(
      new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.sub(from).normalize()),
    )
    rider.add(mesh)
  }
  for (const x of [-0.5, 0.5]) {
    const wheel = new Mesh(new TorusGeometry(0.31, 0.035, 8, 32), material)
    wheel.position.set(x, 0.345, 0)
    rider.add(wheel)
  }
  limb([-0.5, 0.345], [-0.05, 0.345], 0.03)
  limb([-0.05, 0.345], [-0.2, 0.85], 0.03)
  limb([-0.2, 0.85], [-0.5, 0.345], 0.03)
  limb([-0.05, 0.345], [0.36, 0.86], 0.03)
  limb([-0.18, 0.8], [0.36, 0.86], 0.03)
  limb([0.5, 0.345], [0.36, 0.95], 0.03)
  limb([-0.2, 0.98], [0.2, 1.33], 0.1) // back
  limb([0.2, 1.33], [0.42, 0.98], 0.05) // arm
  limb([-0.2, 0.98], [0.1, 0.7], 0.075) // thigh
  limb([0.1, 0.7], [-0.03, 0.25], 0.055) // shin
  const head = new Mesh(new SphereGeometry(0.14, 16, 12), material)
  head.position.set(0.36, 1.5, 0)
  rider.add(head)
  return rider
}

interface Item {
  event: SceneEvent
  x: number
  group: Group
  pole: Mesh<CylinderGeometry, MeshBasicMaterial>
  dot: Mesh
  glow: Sprite
  halo: Mesh
  label: HTMLElement | null
  /** Pole height in px now, and where it is going. */
  height: number
  target: number
  lane: number
}

/** Throws when the browser has no WebGL. */
export function createSeasonScene(container: HTMLElement, callbacks: SceneCallbacks): SeasonScene {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
  container.prepend(canvas)

  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 400)
  const glowMap = glowTexture()
  const ground = groundMaterial()
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  let data: SceneData = { days: 1, events: [], months: [], weeks: [], gaps: [] }
  let world = new Group()
  let items: Item[] = []
  let rider: Group | undefined
  let weekLines: Group | undefined
  let selected: string | undefined
  let hovered: string | undefined
  let [width, height] = [0, 0]
  // Where the camera is, and where it is heading.
  const now = { x: 0, zoom: 1, tilt: 0 }
  const goal = { x: 0, zoom: 1, tilt: 0 }
  let started = false
  let frame = 0
  let last = 0

  const length = () => data.days * DAY
  const fullWidth = () => length() * 1.08
  const clampX = (x: number, zoom: number) => {
    const half = fullWidth() / zoom / 2
    const pad = length() * 0.04
    return Math.max(half - pad, Math.min(length() + pad - half, x))
  }
  const wake = () => {
    if (frame === 0) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  // Building ---------------------------------------------------------------------------

  function clear() {
    scene.remove(world)
    world.traverse((o) => {
      if (o instanceof Mesh || o instanceof Points) {
        ;(o.geometry as BufferGeometry).dispose()
        if (o.material !== ground) (o.material as Material).dispose()
      } else if (o instanceof Sprite) {
        o.material.dispose()
      }
    })
    world = new Group()
  }

  function flat(color: number, opacity = 1) {
    return new MeshBasicMaterial({
      color,
      opacity,
      transparent: opacity < 1,
      side: DoubleSide,
      depthWrite: opacity === 1,
    })
  }

  /** Drawn after the glows and never hidden by the rider or a hill. */
  function onTop(color: number, opacity = 1) {
    return new MeshBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
  }

  function sprite(color: number, opacity: number) {
    return new Sprite(
      new SpriteMaterial({
        map: glowMap,
        color,
        opacity,
        blending: AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }),
    )
  }

  function build() {
    clear()
    const total = length()

    const land = new PlaneGeometry(total + 70, 62, 340, 150)
    land.rotateX(-Math.PI / 2)
    land.translate(total / 2, 0, -19)
    const p = land.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i)))
    land.computeVertexNormals()
    world.add(new Mesh(land, ground))

    // Dusk behind the mountains, and a few stars.
    const sun = sprite(0xff9d5c, 0.5)
    sun.position.set(total * 0.72, 6, -52)
    sun.scale.set(60, 26, 1)
    sun.renderOrder = -1
    world.add(sun)
    const stars: number[] = []
    for (let i = 0; i < 160; i++) {
      stars.push((hash(i, 1) * 1.8 - 0.4) * total, 9 + hash(i, 2) * 16, -56)
    }
    const sky = new BufferGeometry()
    sky.setAttribute('position', new Float32BufferAttribute(stars, 3))
    const starPoints = new Points(
      sky,
      new PointsMaterial({
        color: WHITE,
        size: 1.6,
        sizeAttenuation: false,
        opacity: 0.5,
        transparent: true,
      }),
    )
    starPoints.renderOrder = -2
    world.add(starPoints)

    // The road: dark asphalt, lit edges, and brighter where she has already been.
    const [from, to] = [-40, data.days + 40]
    const travelled = data.today
    world.add(new Mesh(ribbon(from, to, ROAD, 0), flat(0x0e0c1b)))
    for (const side of [-ROAD, ROAD]) {
      world.add(new Mesh(ribbon(from, to, 0.04, 0.006, side), flat(0x8f7ff0, 0.75)))
    }
    world.add(new Mesh(ribbon(0, data.days, 0.022, 0.006), flat(0x6b6590, 0.9)))
    if (travelled !== undefined && travelled > 0) {
      world.add(new Mesh(ribbon(0, travelled, 0.05, 0.01), flat(WHITE)))
    }
    for (const month of data.months) {
      world.add(
        new Mesh(ribbon(month.day - 0.22, month.day + 0.22, ROAD, 0.008), flat(0xbcb7d4, 0.8)),
      )
    }
    weekLines = new Group()
    for (const day of data.weeks) {
      weekLines.add(new Mesh(ribbon(day - 0.06, day + 0.06, ROAD, 0.007), flat(0x8a84ad, 0.55)))
    }
    world.add(weekLines)

    const before = new Map(items.map((i) => [i.event.id, i]))
    items = data.events.map((event) => {
      const color = event.mandatory ? AMBER : VIOLET
      const x = ((event.start + event.end) / 2) * DAY
      const group = new Group()
      group.position.set(x, roadY(x), roadZ(x))
      const pole = new Mesh(new CylinderGeometry(1, 1, 1, 8), flat(color, event.past ? 0.35 : 0.85))
      const dot = new Mesh(new SphereGeometry(1, 24, 16), onTop(color, event.past ? 0.6 : 1))
      const glow = sprite(color, event.past ? 0.2 : 0.45)
      dot.renderOrder = 3
      glow.renderOrder = 1
      const halo = new Mesh(new RingGeometry(1.35, 1.62, 48), onTop(WHITE))
      halo.renderOrder = 3
      halo.visible = false
      group.add(glow, pole, dot, halo)
      world.add(group)
      if (event.camp) {
        // A camp lights the days it covers.
        world.add(
          new Mesh(
            ribbon(event.start, event.end, ROAD * 0.8, 0.012),
            flat(color, event.past ? 0.25 : 0.6),
          ),
        )
      }
      const old = before.get(event.id)
      return {
        event,
        x,
        group,
        pole,
        dot,
        glow,
        halo,
        label: container.querySelector<HTMLElement>(`[data-event="${CSS.escape(event.id)}"]`),
        height: old?.height ?? 0,
        target: POLE,
        lane: 0,
      }
    })

    rider = undefined
    if (data.today !== undefined) {
      rider = makeRider(flat(WHITE))
      const x = data.today * DAY
      rider.position.set(x, roadY(x) + 0.01, roadZ(x))
      world.add(rider)
    }
    scene.add(world)
  }

  /** Labels that would overlap at this zoom go on different lanes, so poles differ in height. */
  function layout() {
    if (width === 0) return
    const pxPerDay = (width * goal.zoom * DAY) / fullWidth()
    const lanes = assignLanes(
      items.map((i) => ({
        center: (i.x / DAY) * pxPerDay,
        width: (i.label?.offsetWidth ?? 0) + 8,
      })),
      LANES,
    )
    items.forEach((item, i) => {
      item.lane = lanes[i] ?? -1
    })
  }

  /** Lanes are level across the view although the road rises and falls: a pole in a dip is taller. */
  function level() {
    const viewW = fullWidth() / goal.zoom
    const inView = items.filter((i) => Math.abs(i.x - goal.x) < viewW * 0.55)
    const top = Math.max(...inView.map((i) => roadY(i.x)))
    for (const item of items) {
      const dip = inView.includes(item) ? ((top - roadY(item.x)) * width) / viewW : 0
      item.target = POLE + Math.max(0, item.lane) * LANE + dip
    }
  }

  // Drawing ----------------------------------------------------------------------------

  const point = new Vector3()
  function project(x: number, y: number, z: number) {
    point.set(x, y, z).project(camera)
    return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height }
  }

  function place(el: HTMLElement | null, x: number, y: number, visible: boolean) {
    if (!el) return
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`
    el.style.opacity = visible ? '' : '0'
    el.style.pointerEvents = visible ? '' : 'none'
  }

  const find = (attribute: string, key: string) =>
    container.querySelector<HTMLElement>(`[data-${attribute}="${CSS.escape(key)}"]`)

  function draw() {
    const viewW = fullWidth() / now.zoom
    const viewH = (viewW * height) / width
    const px = viewW / width // world units per pixel at the road
    const distance = viewH / 2 / Math.tan((FOV * Math.PI) / 360)
    // Close up, the camera follows the road's height; from afar it stays level.
    const follow = Math.min(1, (now.zoom - 1) / 2)
    const y = roadY(now.x) * follow + viewH * DROP
    camera.aspect = width / height
    camera.near = distance / 20
    camera.position.set(
      now.x + now.tilt * distance * 0.06,
      y + Math.sin(PITCH) * distance,
      Math.cos(PITCH) * distance + roadZ(now.x) * follow,
    )
    camera.lookAt(now.x, y, roadZ(now.x) * follow)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    ground.uniforms.fogNear = { value: distance + 4 }
    ground.uniforms.fogFar = { value: distance + 42 }
    const pxPerDay = DAY / px
    if (weekLines) weekLines.visible = pxPerDay >= WEEKS_FROM

    for (const item of items) {
      const { event, group, pole, dot, glow, halo, label } = item
      const active = event.id === selected || event.id === hovered
      const size = (active ? 8 : 6) * px
      dot.scale.setScalar(size)
      dot.position.y = size
      glow.scale.setScalar((event.id === selected ? 90 : active ? 70 : 46) * px)
      glow.position.y = size
      halo.visible = event.id === selected
      halo.scale.setScalar(size)
      halo.position.y = size
      halo.quaternion.copy(camera.quaternion)
      const tall = item.height * px
      pole.scale.set(0.8 * px, tall, 0.8 * px)
      pole.position.y = tall / 2
      const shown = item.lane >= 0 || active
      pole.visible = shown
      const at = project(group.position.x, group.position.y + tall, group.position.z)
      place(label, at.x, at.y - (label?.offsetHeight ?? 0), shown)
      if (label) label.style.zIndex = active ? '20' : String(10 - item.lane)
    }

    let todayX: number | undefined
    if (rider && data.today !== undefined) {
      rider.scale.setScalar(22 * px)
      const at = project(rider.position.x, rider.position.y, rider.position.z)
      todayX = at.x
      place(container.querySelector('[data-today]'), at.x, at.y + 12, true)
    }
    for (const month of data.months) {
      const x = month.day * DAY
      const at = project(x, roadY(x), roadZ(x) + ROAD)
      const clear = todayX === undefined || Math.abs(at.x - todayX) > 44
      place(find('month', month.key), at.x, at.y + 10, clear)
    }
    for (const gap of data.gaps) {
      const x = ((gap.from + gap.to) / 2) * DAY
      const at = project(x, roadY(x), roadZ(x) + ROAD)
      place(find('gap', gap.key), at.x, at.y + 32, (gap.to - gap.from) * pxPerDay > 84)
    }
    renderer.render(scene, camera)
  }

  function tick(time: number) {
    frame = 0
    if (width === 0) return
    const ease = calm ? 1 : 1 - Math.exp(-Math.min(0.05, (time - last) / 1000) * 9)
    last = time
    const motion = { left: false }
    const step = (from: number, to: number, small: number) => {
      if (Math.abs(to - from) < small) return to
      motion.left = true
      return from + (to - from) * ease
    }
    now.zoom = step(now.zoom, goal.zoom, 0.001)
    now.x = step(now.x, goal.x, 0.0005)
    now.tilt = step(now.tilt, goal.tilt, 0.002)
    level()
    for (const item of items) item.height = step(item.height, item.target, 0.2)
    draw()
    if (motion.left) frame = requestAnimationFrame(tick)
  }

  // Moving -----------------------------------------------------------------------------

  /** Zooms, keeping the date at `at` (0–1 across the view) where it is. */
  function zoomTo(zoom: number, at: number) {
    const next = Math.max(1, Math.min(MAX_ZOOM, zoom))
    const share = at - 0.5
    const still = goal.x + (share * fullWidth()) / goal.zoom
    goal.zoom = next
    goal.x = clampX(still - (share * fullWidth()) / next, next)
    callbacks.onZoom(next)
    layout()
    wake()
  }

  function pan(dx: number) {
    goal.x = clampX(goal.x - (dx * fullWidth()) / goal.zoom / width, goal.zoom)
    wake()
  }

  /** The event under the pointer: its light, its pole or the road just around it. */
  function pick(clientX: number, clientY: number): string | undefined {
    const box = container.getBoundingClientRect()
    const [x, y] = [clientX - box.left, clientY - box.top]
    let best: string | undefined
    let nearest = 18
    for (const item of items) {
      const { position } = item.group
      const base = project(position.x, position.y, position.z)
      const dy = Math.max(0, y - base.y, base.y - (item.lane >= 0 ? item.height : 0) - y)
      const off = Math.hypot(x - base.x, dy)
      if (off < nearest) {
        nearest = off
        best = item.event.id
      }
    }
    return best
  }

  // Input ------------------------------------------------------------------------------

  const pointers = new Map<number, { x: number; y: number }>()
  let dragged = false
  let pinch = 0

  const setHover = (id: string | undefined) => {
    canvas.style.cursor = id ? 'pointer' : goal.zoom > 1 ? 'grab' : 'default'
    if (id === hovered) return
    hovered = id
    for (const item of items) item.label?.toggleAttribute('data-hover', item.event.id === id)
    wake()
  }

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size === 1) dragged = false
    pinch = 0
  }
  const onMove = (e: PointerEvent) => {
    const box = container.getBoundingClientRect()
    const was = pointers.get(e.pointerId)
    if (!was) {
      if (e.pointerType !== 'mouse') return
      if (!calm) goal.tilt = ((e.clientX - box.left) / box.width) * 2 - 1
      if (e.target === canvas) setHover(pick(e.clientX, e.clientY))
      wake()
      return
    }
    if (pointers.size === 2) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a, b] = [...pointers.values()]
      if (!a || !b) return
      const spread = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch > 0) zoomTo((goal.zoom * spread) / pinch, ((a.x + b.x) / 2 - box.left) / box.width)
      pinch = spread
      dragged = true
      return
    }
    const dx = e.clientX - was.x
    if (!dragged && Math.abs(dx) < 5) return
    if (!dragged) {
      dragged = true
      container.setPointerCapture(e.pointerId)
      canvas.style.cursor = 'grabbing'
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    pan(dx)
  }
  const onUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId)
    if (dragged) canvas.style.cursor = goal.zoom > 1 ? 'grab' : 'default'
  }
  const onClick = (e: MouseEvent) => {
    // The end of a drag is not a click.
    if (dragged && e.detail > 0) {
      e.preventDefault()
      e.stopPropagation()
      dragged = false
      return
    }
    if (e.target !== canvas) return
    const id = pick(e.clientX, e.clientY)
    if (id) callbacks.onSelect(id)
  }
  const onLeave = () => {
    goal.tilt = 0
    setHover(undefined)
    wake()
  }
  const onWheel = (e: WheelEvent) => {
    const box = container.getBoundingClientRect()
    // A pinch on a trackpad arrives as Ctrl + scroll. Plain scrolling stays the page's.
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      const delta = Math.max(-40, Math.min(40, e.deltaY))
      zoomTo(goal.zoom * Math.exp(-delta * 0.012), (e.clientX - box.left) / box.width)
    } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && goal.zoom > 1) {
      e.preventDefault()
      pan(-e.deltaX)
    }
  }
  const onDouble = (e: MouseEvent) => {
    if (e.target !== canvas) return
    const box = container.getBoundingClientRect()
    zoomTo(goal.zoom * 2, (e.clientX - box.left) / box.width)
  }

  container.addEventListener('pointerdown', onDown)
  container.addEventListener('pointermove', onMove)
  container.addEventListener('pointerup', onUp)
  container.addEventListener('pointercancel', onUp)
  container.addEventListener('pointerleave', onLeave)
  container.addEventListener('click', onClick, true)
  container.addEventListener('dblclick', onDouble)
  container.addEventListener('wheel', onWheel, { passive: false })

  const resize = () => {
    const box = container.getBoundingClientRect()
    if (box.width === 0 || (box.width === width && box.height === height)) return
    ;[width, height] = [box.width, box.height]
    renderer.setSize(width, height, false)
    layout()
    wake()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)

  return {
    setData(next) {
      data = next
      build()
      goal.x = clampX(started ? goal.x : length() / 2, goal.zoom)
      if (!started) now.x = goal.x
      started = true
      resize()
      layout()
      wake()
    },
    select(id) {
      selected = id
      wake()
    },
    hover: setHover,
    reveal(id) {
      const item = items.find((i) => i.event.id === id)
      if (!item) return
      // Nearly in the middle already, or the whole season in view: nothing to do.
      goal.x = clampX(item.x, goal.zoom)
      wake()
    },
    zoomBy(factor) {
      // Around the selected event when it is in view.
      const item = items.find((i) => i.event.id === selected)
      const at = item ? 0.5 + ((item.x - goal.x) * goal.zoom) / fullWidth() : 0.5
      zoomTo(goal.zoom * factor, at >= 0 && at <= 1 ? at : 0.5)
    },
    reset() {
      zoomTo(1, 0.5)
    },
    dispose() {
      cancelAnimationFrame(frame)
      frame = -1
      observer.disconnect()
      container.removeEventListener('pointerdown', onDown)
      container.removeEventListener('pointermove', onMove)
      container.removeEventListener('pointerup', onUp)
      container.removeEventListener('pointercancel', onUp)
      container.removeEventListener('pointerleave', onLeave)
      container.removeEventListener('click', onClick, true)
      container.removeEventListener('dblclick', onDouble)
      container.removeEventListener('wheel', onWheel)
      clear()
      ground.dispose()
      glowMap.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

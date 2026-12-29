// The handmade mailbox from the video, rebuilt piece by piece.
import * as T from './vendor/three.js'
import { COLOR, paper, mesh, surface, bow, twine, join, canvas, texture, drawGarland, drawLights } from './paper.js'

export const LENGTH = 1.6, HEIGHT = .8, HALF = .62
const X = LENGTH / 2

// Arch cross-section, walked by arc length: s = 0 front bottom edge, .5 top, 1 back bottom edge.
const arch = Array.from({ length: 401 }, (_, i) => {
  const z = HALF * (1 - i / 200)
  return { z, y: HEIGHT * (1 - Math.pow(Math.abs(z) / HALF, 2.7)), d: 0 }
})
for (let i = 1; i < arch.length; i++) arch[i].d = arch[i - 1].d + Math.hypot(arch[i].z - arch[i - 1].z, arch[i].y - arch[i - 1].y)
const ARC = arch[400].d

function onArch(s, off) {
  const d = T.MathUtils.clamp(s, 0, 1) * ARC
  let i = 1
  while (i < 400 && arch[i].d < d) i++
  const a = arch[i - 1], b = arch[i], k = (d - a.d) / (b.d - a.d)
  const tz = b.z - a.z, ty = b.y - a.y, l = Math.hypot(tz, ty)
  return { z: a.z + tz * k + ty / l * off, y: a.y + ty * k - tz / l * off }
}

// A piece of card wrapped onto the arch, with corrugation and cut edges.
function wrap(x0, x1, s0, s1, off, mat, ridge) {
  const lenX = x1 - x0, lenS = (s1 - s0) * ARC, pitch = .052, amp = .012
  const lift = (u, v) => !ridge ? off : off + amp * (1 + Math.sin((ridge === 's' ? v * lenS : u * lenX) / pitch * Math.PI * 2))
  const at = (u, v, o) => { const p = onArch(s0 + (s1 - s0) * v, o); return [x0 + lenX * u, p.y, p.z] }
  const nu = ridge === 'x' ? Math.ceil(lenX / pitch * 7) : 1
  const nv = Math.ceil(ridge === 's' ? lenS / pitch * 7 : lenS / .03)
  const g = new T.Group()
  g.add(mesh(surface((u, v) => at(u, v, lift(u, v)), nu, nv), mat))
  if (off > 0) for (const e of [0, 1]) {
    g.add(mesh(surface((u, v) => at(e, v, lift(e, v) * u), 1, nv), mat))
    g.add(mesh(surface((u, v) => at(u, e, lift(u, e) * v), nu, 1), mat))
  }
  return g
}

function endPanel(mat) {
  const s = new T.Shape(arch.filter((_, i) => i % 5 === 0).map(p => new T.Vector2(p.z, p.y)))
  const g = new T.ExtrudeGeometry(s, { depth: .014, bevelEnabled: false })
  return new T.Mesh(g, [mat, paper('#e88a98')])
}

function drawLabel(g, w, h, name) {
  g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, w, h)
  drawGarland(g, w * .02, h * .11, w * .96, h * .15)
  g.textAlign = 'center'; g.textBaseline = 'middle'
  let size = h * .36
  do { g.font = `${size}px "Great Vibes"`; size *= .95 } while (g.measureText(name).width > w * .84)
  g.fillStyle = '#bb2440'; g.fillText(name, w / 2, h * .56)
  g.font = `${h * .1}px "Londrina Solid"`; g.letterSpacing = `${h * .012}px`
  g.fillStyle = '#c9576a'; g.fillText('MINIWE', w / 2, h * .82)
  g.letterSpacing = '0px'
  drawLights(g, w * .04, h * .84, w * .3, h * .085)
  drawLights(g, w * .66, h * .84, w * .3, h * .085)
}

export function makeMailbox() {
  const root = new T.Group()
  const red = paper(COLOR.red, { side: T.DoubleSide }), cream = paper(COLOR.cream, { side: T.DoubleSide })
  const plum = paper(COLOR.plum, { side: T.DoubleSide }), brown = paper(COLOR.brown, { side: T.DoubleSide })

  root.add(wrap(-X, X, 0, 1, 0, red))
  root.add(mesh(new T.BoxGeometry(LENGTH, .012, HALF * 2), red, { y: .006 }))

  const back = endPanel(red)
  back.rotation.y = -Math.PI / 2; back.position.x = -X; back.castShadow = true
  root.add(back)

  // The end door hinges on its bottom edge.
  const door = new T.Group()
  door.position.set(X, .008, 0)
  const panel = endPanel(red)
  panel.rotation.y = Math.PI / 2; panel.castShadow = panel.receiveShadow = true
  door.add(panel); root.add(door)

  root.add(wrap(-X, -X + .25, .005, .995, .004, cream, 's'), wrap(X - .25, X, .005, .995, .004, cream, 's'))

  // Mail slot on top, framed in black corrugated strips.
  root.add(wrap(-.29, .25, .445, .555, .003, paper('#4a0c1a')))
  root.add(wrap(-.31, .27, .415, .455, .005, plum, 'x'), wrap(-.31, .27, .545, .585, .005, plum, 'x'))
  root.add(wrap(-.31, -.24, .455, .545, .005, plum, 's'), wrap(.2, .27, .455, .545, .005, plum, 's'))

  // Flag to the right of the name label.
  root.add(wrap(.37, .46, .07, .335, .008, brown, 's'), wrap(.39, .59, .265, .35, .03, brown, 's'))

  const labelMat = paper('#fff', { bumpScale: .3 })
  const label = wrap(-.5, .345, .135, .335, .006, labelMat)
  root.add(label)

  const ribbon = bow(COLOR.green, .92)
  const p = onArch(.7, .02), q = onArch(.7, .12)
  ribbon.position.set(.02, p.y, p.z)
  ribbon.lookAt(.02, q.y, q.z)
  root.add(ribbon)

  const v = (x, y, z) => new T.Vector3(x, y, z)
  const loop = twine(new T.CatmullRomCurve3([v(.05, -.06, .01), v(.06, .12, 0), v(-.03, .36, -.01), v(-.1, .6, 0), v(.02, .76, .02), v(.15, .6, .03), v(.13, .36, .02), v(.08, .12, .02), v(.09, -.06, 0)]), .021, 20)
  loop.position.y = HEIGHT
  root.add(loop)

  // The inside warms up when the door opens. A real light here would slow every frame down.
  const glow = paper(COLOR.red, { side: T.DoubleSide, emissive: '#ff5a26', emissiveIntensity: 0 })
  root.add(wrap(-X + .01, X - .004, .004, .996, -.006, glow))
  root.add(mesh(new T.PlaneGeometry(LENGTH - .02, HALF * 2 - .03), glow, { y: .014, rx: -Math.PI / 2 }))

  join(root, [door, loop, label]) // the label gets its picture later
  return {
    root, door, loop, glow,
    setName(name) { // returns the new label picture
      labelMat.map?.dispose()
      labelMat.map = texture(canvas(1400, 700, (g, w, h) => drawLabel(g, w, h, name)))
      labelMat.needsUpdate = true
      return labelMat.map
    },
  }
}

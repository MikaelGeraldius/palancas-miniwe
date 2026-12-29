// The fireside room: everything is cut, folded or corrugated card.
import * as T from './vendor/three.js'
import { COLOR, paper, rand, canvas, texture, mesh, box, grainUV, corrugated, bow, surface, join } from './paper.js'

const FLOOR = -1.5, WALL = -3.6

const glowTexture = texture(canvas(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, w, w)
}))
const halo = (color, size, opacity) => {
  const s = new T.Sprite(new T.SpriteMaterial({ map: glowTexture, color, opacity, blending: T.AdditiveBlending, depthWrite: false }))
  s.scale.setScalar(size)
  return s
}

// Six-fold paper snowflake: fold, snip, unfold.
function snowflake(size) {
  return canvas(512, 512, (g, w) => {
    g.translate(w / 2, w / 2)
    const cuts = Array.from({ length: 5 }, (_, i) => [rand(.24, .3) + i * .135, rand(.035, .06), rand(.05, .085)])
    const edge = rand(.8, .9), notch = rand(.1, .18)
    g.fillStyle = '#fff'
    g.beginPath()
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, r = w * .49 * (i % 4 === 0 ? 1 : i % 2 ? edge - notch : edge)
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.fill()
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 12; i++) {
      g.save(); g.rotate(i * Math.PI / 6)
      for (const [r, a, b] of cuts) {
        const x = r * w * .47 * (i % 2 ? 1 : .92)
        g.beginPath(); g.moveTo(x, -b * w * (i % 2 ? .55 : 1)); g.lineTo(x + a * w, 0); g.lineTo(x, b * w * (i % 2 ? .55 : 1)); g.lineTo(x - a * w, 0); g.fill()
      }
      g.restore()
    }
  })
}

const flakeMat = () => {
  const map = texture(snowflake())
  return new T.MeshLambertMaterial({ map, color: COLOR.white, alphaTest: .5, side: T.DoubleSide })
}

// Round paper doily: scalloped rim and rings of punched holes.
const doilyMat = new T.MeshLambertMaterial({
  color: COLOR.white, transparent: true, map: texture(canvas(1024, 1024, (g, w) => {
    g.translate(w / 2, w / 2); g.fillStyle = '#fff'
    const ring = (n, r, draw, turn = 0) => { for (let i = 0; i < n; i++) { g.save(); g.rotate((i + turn) / n * Math.PI * 2); g.translate(r, 0); g.beginPath(); draw(); g.fill(); g.restore() } }
    g.beginPath(); g.arc(0, 0, 462, 0, 7); g.fill()
    ring(36, 462, () => g.arc(0, 0, 41, 0, 7))
    g.globalCompositeOperation = 'destination-out'
    ring(36, 468, () => g.arc(0, 0, 15, 0, 7))
    ring(36, 418, () => g.ellipse(0, 0, 20, 9, 0, 0, 7), .5)
    ring(18, 345, () => { g.moveTo(-42, 0); g.quadraticCurveTo(0, 38, 46, 0); g.quadraticCurveTo(0, -38, -42, 0) })
    ring(18, 352, () => g.arc(0, 0, 13, 0, 7), .5)
    ring(18, 300, () => g.arc(0, 0, 8, 0, 7), .5)
    ring(12, 215, () => { g.moveTo(-50, 0); g.quadraticCurveTo(10, 42, 48, 0); g.quadraticCurveTo(10, -42, -50, 0) })
    ring(12, 245, () => g.arc(0, 0, 11, 0, 7), .5)
  })),
})

function pleatedCone(r, h, mat, pleats = 22) {
  const g = surface((u, v) => {
    const k = u * pleats % 1, zig = Math.abs(k - .5) * 2
    const a = u * Math.PI * 2, rr = r * (1 - v * .93) * (.84 + .16 * zig)
    return [Math.cos(a) * rr, h * v + (zig - .5) * .05 * (1 - v), -Math.sin(a) * rr]
  }, pleats * 2, 1)
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  return mesh(flat, mat)
}

function flame(w, h, color) {
  const s = new T.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(-w * .75, h * .08, -w * .55, h * .42, -w * .22, h * .62)
  s.quadraticCurveTo(-w * .12, h * .8, w * .06, h)
  s.quadraticCurveTo(w * .1, h * .74, w * .3, h * .56)
  s.bezierCurveTo(w * .62, h * .36, w * .66, h * .08, 0, 0)
  return mesh(new T.ExtrudeGeometry(s, { depth: .02, bevelEnabled: false }),
    new T.MeshBasicMaterial({ color, toneMapped: false }), { cast: false, receive: false })
}

function stocking(color, letter) {
  const g = new T.Group(), s = new T.Shape()
  s.moveTo(-.15, 0); s.lineTo(.15, 0); s.lineTo(.15, -.42)
  s.bezierCurveTo(.17, -.52, .42, -.5, .4, -.66); s.bezierCurveTo(.38, -.78, .1, -.77, -.04, -.74)
  s.bezierCurveTo(-.18, -.7, -.15, -.55, -.15, -.42)
  g.add(mesh(grainUV(new T.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false })), paper(color)))
  const cuff = corrugated(.38, .15, paper(COLOR.cream), 'x', .045, .012)
  cuff.position.set(0, -.04, .06); g.add(cuff)
  const tag = texture(canvas(128, 128, (c, w) => {
    c.font = `${w * .9}px "Great Vibes"`; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillStyle = COLOR.cream; c.fillText(letter, w / 2, w * .54)
  }))
  g.add(mesh(new T.PlaneGeometry(.3, .3), new T.MeshLambertMaterial({ map: tag, transparent: true }), { y: -.44, z: .056, cast: false }))
  return g
}

function gift(w, h, d, color, ribbon, at) {
  const g = new T.Group()
  g.add(box(w, h, d, paper(color), { y: h / 2 }))
  g.add(box(w * .16, h + .012, d + .012, paper(ribbon), { y: h / 2 }), box(w + .012, h + .012, d * .16, paper(ribbon), { y: h / 2 }))
  const b = bow(ribbon, Math.min(w, d) * .95)
  b.rotation.x = -Math.PI / 2; b.position.y = h; g.add(b)
  g.position.set(at[0], FLOOR, at[1]); g.rotation.y = at[2]
  return g
}

export function makeRoom() {
  const room = new T.Group(), moving = []

  // Wallpaper: little block-printed firs.
  const wallpaper = texture(canvas(512, 512, (g, w) => {
    g.fillStyle = COLOR.pine; g.fillRect(0, 0, w, w)
    for (const [x, y] of [[128, 128], [384, 384]]) {
      g.fillStyle = '#2a6d55'
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x, y - 62 + i * 28); g.lineTo(x - 22 - i * 9, y - 14 + i * 28); g.lineTo(x + 22 + i * 9, y - 14 + i * 28); g.fill() }
      g.fillRect(x - 5, y + 42, 10, 16)
    }
    g.fillStyle = '#c9a25d'
    for (const [x, y] of [[384, 128], [128, 384]]) for (let k = 0; k < 8; k++) {
      g.save(); g.translate(x, y); g.rotate(k * Math.PI / 4); g.fillRect(-2, 5, 4, k % 2 ? 9 : 17); g.restore()
    }
  }), [16, 8])
  const wall = mesh(new T.PlaneGeometry(16, 8), new T.MeshLambertMaterial({ map: wallpaper }), { y: FLOOR + 4, z: WALL, cast: false })
  room.add(wall)

  // Floorboards
  for (let i = 0; i < 9; i++) {
    const c = new T.Color(COLOR.kraft).multiplyScalar(rand(.62, .8))
    room.add(box(16, .05, .78, paper(c), { y: FLOOR - .025, z: WALL + .4 + i * .8, cast: false }))
  }
  room.add(box(16, .34, .06, paper(COLOR.cream), { y: FLOOR + .17, z: WALL + .03 }))

  // Fireplace: cream card bricks around a plum firebox.
  const brick = (x0, x1, y0, y1, z0, z1) => {
    const bw = .36, bh = .155, rows = Math.round((y1 - y0) / bh), list = []
    for (let r = 0; r < rows; r++) {
      let x = x0
      while (x < x1 - .01) {
        const w = Math.min(x === x0 && r % 2 ? bw / 2 : bw, x1 - x)
        list.push([x + w / 2, y0 + (r + .5) * (y1 - y0) / rows, w]); x += w
      }
    }
    const m = new T.InstancedMesh(grainUV(new T.BoxGeometry(1, (y1 - y0) / rows - .018, z1 - z0)), paper('#fff'), list.length)
    const o = new T.Object3D(), c = new T.Color()
    list.forEach(([x, y, w], i) => {
      o.position.set(x, y, (z0 + z1) / 2 + rand(-.012, .012)); o.scale.x = w - .018; o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.set(rand() > .82 ? '#d8a583' : rand() > .5 ? '#ecdcba' : '#e2cfa8').multiplyScalar(rand(.9, 1)))
    })
    m.castShadow = m.receiveShadow = true
    room.add(m)
    room.add(box(x1 - x0, y1 - y0, z1 - z0 - .06, paper('#a58c68'), { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 }))
  }
  brick(-1.75, -1.05, FLOOR, .75, WALL, WALL + .75)
  brick(1.05, 1.75, FLOOR, .75, WALL, WALL + .75)
  brick(-1.75, 1.75, .75, 1.22, WALL, WALL + .75)
  brick(-1.4, 1.4, 1.4, 5.2, WALL, WALL + .4)
  room.add(mesh(new T.PlaneGeometry(2.1, 2.3), paper(COLOR.plum), { y: FLOOR + 1.12, z: WALL + .04, cast: false }))
  room.add(box(3.8, .06, 1.3, paper('#8d7257'), { y: FLOOR + .03, z: WALL + .7 }))
  room.add(box(3.9, .12, 1, paper(COLOR.brown), { y: 1.32, z: WALL + .5 }))
  const lip = corrugated(3.9, .13, paper(COLOR.brown), 'x', .07, .018)
  lip.position.set(0, 1.32, WALL + 1); room.add(lip)

  // Fire
  for (const [x, z, r] of [[-.25, .42, .12], [.28, .4, -.16], [0, .56, .05]]) {
    const log = mesh(grainUV(new T.CylinderGeometry(.1, .1, 1.15, 14)), paper(COLOR.brown), { x, y: FLOOR + .2 + (z > .5 ? 0 : .06), z: WALL + z, rz: Math.PI / 2 + r })
    room.add(log)
  }
  const flames = new T.Group()
  for (const [w, h, c, n, z] of [[.66, 1.75, '#c9302a', 5, .3], [.54, 1.38, '#ee7330', 4, .4], [.4, .98, '#ffc65c', 4, .5]])
    for (let i = 0; i < n; i++) {
      const f = flame(w, h * rand(.78, 1.05), c)
      f.position.set((i - (n - 1) / 2) * (1.35 / n), FLOOR + .25, WALL + z)
      f.userData.phase = rand(0, 9); flames.add(f)
    }
  room.add(flames)
  const fire = new T.PointLight('#ff9448', 15, 9, 1.6)
  fire.position.set(0, FLOOR + .95, WALL + 1.15); room.add(fire)
  const fireGlow = halo('#ff7a2a', 4.2, .16)
  fireGlow.position.set(0, FLOOR + .9, WALL + .9); room.add(fireGlow)

  // Mantel: pine garland with lights, two stockings, a paper village.
  const swag = t => { const u = t * 2 - 1; return new T.Vector3(u * 1.95, 1.33 - .26 * Math.abs(Math.sin(t * Math.PI * 2)), WALL + 1.08) }
  const leaf = surface((u, v) => [(u - .5) * .07 * Math.sin(Math.PI * Math.min(1, v + .12)), v * .24, Math.abs(u - .5) * .035], 2, 5)
  const needles = new T.InstancedMesh(leaf, paper('#fff', { side: T.DoubleSide }), 620)
  const o = new T.Object3D(), c = new T.Color()
  for (let i = 0; i < 620; i++) {
    o.position.copy(swag(rand())).add(new T.Vector3(rand(-.02, .02), rand(-.04, .04), rand(-.03, .05)))
    o.rotation.set(rand(-.9, 1.1), rand(-.6, .6), rand(-Math.PI, Math.PI)); o.scale.setScalar(rand(.65, 1.1)); o.updateMatrix()
    needles.setMatrixAt(i, o.matrix)
    needles.setColorAt(i, c.set(['#2c7a55', '#1f6446', '#3f9168', '#185039'][i % 4]))
  }
  needles.castShadow = needles.receiveShadow = true; room.add(needles)
  const glows = []
  const bulb = (x, y, z, k = 1) => {
    room.add(mesh(new T.SphereGeometry(.03 * k, 10, 8), new T.MeshBasicMaterial({ color: '#ffe3a1' }), { x, y, z, cast: false, receive: false }))
    glows.push({ at: new T.Vector3(x, y, z), half: .17 * k, phase: rand(0, 9) })
  }
  for (let i = 0; i < 13; i++) { const p = swag((i + .5) / 13); bulb(p.x, p.y - .02, p.z + .09) }
  const s1 = stocking(COLOR.red, 'G'), s2 = stocking(COLOR.green, '')
  s1.position.set(-1.45, 1.16, WALL + .9); s1.rotation.z = .05
  s2.position.set(1.3, 1.16, WALL + .9); s2.rotation.z = -.04
  room.add(s1, s2)
  for (const [x, w, h, col, roof] of [[-1.55, .3, .36, COLOR.cream, COLOR.red], [-1.18, .24, .5, '#d99a6c', COLOR.plum], [1.2, .3, .42, COLOR.red, COLOR.cream], [1.58, .26, .3, COLOR.cream, COLOR.green]]) {
    const z = WALL + .72, y = 1.38
    room.add(box(w, h, .2, paper(col), { x, y: y + h / 2, z }))
    const s = new T.Shape(); s.moveTo(-w * .62, 0); s.lineTo(0, w * .7); s.lineTo(w * .62, 0)
    room.add(mesh(grainUV(new T.ExtrudeGeometry(s, { depth: .24, bevelEnabled: false })), paper(roof), { x, y: y + h, z: z - .12 }))
    for (const dx of [-.22, .22]) room.add(mesh(new T.PlaneGeometry(w * .22, w * .3), new T.MeshBasicMaterial({ color: '#ffc765' }), { x: x + dx * w, y: y + h * .55, z: z + .102, cast: false }))
  }

  // Tree
  const tree = new T.Group(); tree.position.set(3.05, FLOOR, WALL + 1.35)
  tree.add(mesh(grainUV(new T.CylinderGeometry(.12, .14, .6, 12)), paper(COLOR.brown), { y: .3 }))
  const tiers = [[1.15, 1.1, .42], [1, 1, .95], [.82, .92, 1.45], [.62, .82, 1.95], [.42, .72, 2.42]]
  tiers.forEach(([r, h, y], i) => {
    const m = pleatedCone(r, h, paper(['#1c6a48', '#227a53'][i % 2], { side: T.DoubleSide }), 24 - i * 2)
    m.position.y = y; m.rotation.y = i; tree.add(m)
    for (let k = 0; k < 7 - i; k++) {
      const a = k / (7 - i) * Math.PI * 2 + i, rr = r * .94, p = [Math.cos(a) * rr, y + .05, Math.sin(a) * rr]
      if (k % 2) bulb(p[0] + 3.05, p[1] + FLOOR, p[2] + WALL + 1.35, 1.1)
      else tree.add(mesh(new T.IcosahedronGeometry(.085, 1), paper([COLOR.red, COLOR.cream, COLOR.gold][(i + k) % 3], { flatShading: true }), { x: p[0], y: p[1] - .03, z: p[2] }))
    }
  })
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? .1 : .23; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
  tree.add(mesh(new T.ExtrudeGeometry(star, { depth: .04, bevelEnabled: false }), paper(COLOR.gold, { emissive: COLOR.gold, emissiveIntensity: .35 }), { y: 3.25, z: -.02 }))
  room.add(tree)
  // All the glows in one mesh; each one's brightness is the alpha of its four corners.
  const glowGeo = new T.BufferGeometry(), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  glowGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(glows.length * 12), 3))
  glowGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(glows.length * 16).fill(1), 4))
  glowGeo.setAttribute('uv', new T.Float32BufferAttribute(glows.flatMap(() => [0, 0, 1, 0, 1, 1, 0, 1]), 2))
  glowGeo.setIndex(glows.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)))
  const glow = new T.Mesh(glowGeo, new T.MeshBasicMaterial({ map: glowTexture, color: '#ffb347', vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }))
  glow.frustumCulled = false; room.add(glow)
  room.add(gift(.6, .45, .5, COLOR.red, COLOR.cream, [2.15, WALL + 2, .3]), gift(.42, .62, .42, COLOR.cream, COLOR.green, [2.75, WALL + 2.5, -.25]), gift(.5, .3, .5, COLOR.plum, COLOR.gold, [3.5, WALL + 2.5, .5]))

  // Window with a paper night outside
  const win = new T.Group(); win.position.set(-3.1, 1.15, WALL + .05)
  const night = texture(canvas(512, 640, (g, w, h) => {
    g.fillStyle = '#1d2f55'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#24396a'; g.beginPath(); g.arc(w * .7, h * .24, 130, 0, 7); g.fill()
    g.fillStyle = '#f6e9c4'; g.beginPath(); g.arc(w * .7, h * .24, 62, 0, 7); g.fill()
    for (const [y, col] of [[.66, '#3b5484'], [.77, '#8fa6c9'], [.88, '#eef2f4']]) {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h)
      for (let x = 0; x <= w; x += 16) g.lineTo(x, h * y + Math.sin(x * .011 + y * 30) * 26)
      g.lineTo(w, h); g.fill()
    }
  }))
  win.add(mesh(new T.PlaneGeometry(1.7, 2.1), new T.MeshBasicMaterial({ map: night }), { cast: false }))
  for (const x of [-.9, 0, .9]) win.add(box(x ? .15 : .06, 2.3, .14, paper(COLOR.cream), { x, z: .05 }))
  for (const [y, h] of [[1.1, .15], [.1, .06], [-1.12, .2]]) win.add(box(y < -1 ? 2.2 : 1.95, h, y < -1 ? .34 : .14, paper(COLOR.cream), { y, z: y < -1 ? .14 : .05 }))
  const snow = Array.from({ length: 26 }, () => ({ r: rand(.014, .03), x: rand(-.82, .82), y: rand(0, 2), v: rand(.16, .34) }))
  const flakes = new T.InstancedMesh(new T.CircleGeometry(1, 6), new T.MeshBasicMaterial({ color: '#fff' }), snow.length)
  flakes.frustumCulled = false; win.add(flakes)
  room.add(win)

  // Snowflakes on threads
  for (const [x, y, z, r] of [[-1.05, 3.15, -1.6, .3], [1.15, 3.45, -1.8, .36], [-2.2, 3.1, -1.4, .36], [2.1, 3.1, -1.2, .27], [-.35, 3.75, -2, .28], [.5, 3.0, -2.4, .2], [-3.6, 2.9, -2, .3]]) {
    const g = new T.Group(); g.position.set(x, 6, z)
    g.add(mesh(new T.CylinderGeometry(.004, .004, 6 - y, 4), new T.MeshBasicMaterial({ color: '#d8ccb0' }), { y: -(6 - y) / 2, cast: false }))
    g.add(mesh(new T.CircleGeometry(r, 24), flakeMat(), { y: y - 6, cast: false }))
    g.userData.phase = rand(0, 9); room.add(g); moving.push(g)
  }

  // Table with a cut-paper doily, where the mailbox lands
  const rim = canvas(1024, 32, (g, w, h) => { for (let x = 0; x < w; x += 16) { const k = g.createLinearGradient(x, 0, x + 16, 0); k.addColorStop(0, '#8b6a47'); k.addColorStop(.5, '#d6ac79'); k.addColorStop(1, '#8b6a47'); g.fillStyle = k; g.fillRect(x, 0, 16, h) } })
  room.add(mesh(new T.CylinderGeometry(1.75, 1.75, .13, 72), [new T.MeshLambertMaterial({ map: texture(rim, [4, 1]) }), paper('#a87a50'), paper('#a87a50')], { y: -.078 }))
  room.add(mesh(grainUV(new T.CylinderGeometry(.16, .5, 1.4, 20)), paper(COLOR.brown), { y: -.84 }))
  room.add(mesh(new T.CircleGeometry(1.4, 64), doilyMat, { y: -.008, rx: -Math.PI / 2, cast: false }))

  // Light
  room.add(new T.HemisphereLight('#fff3e2', '#4d5a66', 1.35))
  const key = new T.SpotLight('#fff0dd', 88, 18, .82, .7, 1.7)
  key.position.set(-2.6, 5, 4.6); key.target.position.set(0, .4, -.6)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .03; key.shadow.radius = 5
  key.shadow.camera.near = 2; key.shadow.camera.far = 14
  room.add(key, key.target)
  const fill = new T.DirectionalLight('#ffe9d6', .55)
  fill.position.set(5, 2, 4); room.add(fill)

  join(room, [flames, ...moving])
  const place = new T.Matrix4(), corner = new T.Vector3()
  let step = -1

  // Stop-motion: the room moves ten times a second, like a paper animation.
  return {
    room,
    tick(t, calm, facing) { // facing: the camera's rotation, so the glows look at it
      const s = calm ? 0 : Math.floor(t * 10) / 10
      if (s === step) return
      step = s
      for (const f of flames.children) {
        const p = f.userData.phase
        f.scale.set(1 + .06 * Math.sin(s * 7 + p), 1 + .13 * Math.sin(s * 9 + p * 2), 1); f.rotation.z = .07 * Math.sin(s * 6 + p)
      }
      fire.intensity = 15 + 2 * Math.sin(s * 11) + 1.5 * Math.sin(s * 17 + 1)
      const { position, color } = glowGeo.attributes
      glows.forEach(({ at, half, phase }, i) => corners.forEach(([x, y], k) => {
        corner.set(x * half, y * half, 0).applyQuaternion(facing).add(at)
        position.setXYZ(i * 4 + k, corner.x, corner.y, corner.z); color.setW(i * 4 + k, .55 + .25 * Math.sin(s * 1.6 + phase))
      }))
      position.needsUpdate = color.needsUpdate = true
      snow.forEach(({ r, x, y, v }, i) => flakes.setMatrixAt(i, place.makeScale(r, r, 1).setPosition(x, .98 - (y + s * v) % 1.95, .02)))
      flakes.instanceMatrix.needsUpdate = true
      for (const g of moving) { g.rotation.y = Math.sin(s * .35 + g.userData.phase) * .9; g.rotation.z = Math.sin(s * .6 + g.userData.phase) * .012 }
    },
  }
}

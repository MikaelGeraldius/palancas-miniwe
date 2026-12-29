// Paper, ribbon and twine: the craft supplies everything else is built from.
import * as T from './vendor/three.js'

export const COLOR = {
  red: '#db3853', redDark: '#7d1428', cream: '#f3e6c4', plum: '#33242f', brown: '#7a4a35',
  green: '#1f9a3f', pine: '#2b6a55', pineDark: '#123a2f', kraft: '#b98b5e', jute: '#c39a63',
  white: '#fbf6ea', gold: '#e8b04b', ink: '#3b2a26',
}

let seed = 7
export const rand = (a = 0, b = 1) => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return a + (b - a) * (seed / 4294967296)
}

export function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  return c
}

export function texture(c, repeat) {
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat) }
  return t
}

// Card stock grain: fine noise plus a few pressed fibres.
const grain = new T.CanvasTexture(canvas(512, 512, (g, w, h) => {
  const d = g.createImageData(w, h)
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + rand(-38, 38)
    d.data[i + 3] = 255
  }
  g.putImageData(d, 0, 0)
  for (let i = 0; i < 700; i++) {
    g.strokeStyle = `rgba(${rand() > .5 ? '255,255,255' : '0,0,0'},.16)`
    g.beginPath()
    const x = rand(0, w), y = rand(0, h)
    g.moveTo(x, y); g.quadraticCurveTo(x + rand(-14, 14), y + rand(-14, 14), x + rand(-22, 22), y + rand(-22, 22))
    g.stroke()
  }
}))
grain.wrapS = grain.wrapT = T.RepeatWrapping

export const paper = (color, more = {}) => new T.MeshLambertMaterial({
  color, bumpMap: grain, bumpScale: .9, ...more,
})

export const satin = color => new T.MeshPhysicalMaterial({
  color, sheen: 1, sheenRoughness: .35, sheenColor: new T.Color(color).lerp(new T.Color('#fff'), .5),
  side: T.DoubleSide,
})

// UVs in world units, so the grain has one size on every object.
export function grainUV(geo, scale = 1) {
  if (geo.index) geo = geo.toNonIndexed()
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i))
    const [u, v] = z >= x && z >= y ? [p.getX(i), p.getY(i)] : x >= y ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getZ(i)]
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale
  }
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return geo
}

export function mesh(geo, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true, receive = true } = {}) {
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz)
  m.castShadow = cast; m.receiveShadow = receive
  return m
}

export const box = (w, h, d, mat, at) => mesh(grainUV(new T.BoxGeometry(w, h, d)), mat, at)

// Joins the pieces that never move into a few big meshes: same shapes, colours and light, far fewer draws.
// Plain paper of any colour shares one material, with the colour stored in the points. Skips `except` and what is inside it.
export function join(root, except = []) {
  root.updateMatrixWorld(true)
  const home = root.matrixWorld.clone().invert(), sets = new Map()
  const visit = o => {
    if (except.includes(o)) return
    const m = o.material
    if (o.isMesh && !o.isInstancedMesh && !Array.isArray(m) && !m.transparent) {
      const plain = !m.map && m.toneMapped && (m.isMeshBasicMaterial || m.isMeshLambertMaterial && m.emissive.getHex() === 0)
      const key = [plain ? [m.type, m.side, m.bumpScale, m.flatShading] : m.uuid, o.castShadow, o.receiveShadow].join()
      if (!sets.has(key)) sets.set(key, { plain, list: [] })
      sets.get(key).list.push(o)
    }
    o.children.forEach(visit)
  }
  visit(root)
  for (const { plain, list } of sets.values()) {
    if (list.length < 2) continue
    const pos = [], normal = [], uv = [], color = [], index = []
    for (const o of list) {
      const g = o.geometry.clone().applyMatrix4(home.clone().multiply(o.matrixWorld)), n = g.attributes.position.count, first = pos.length / 3, c = o.material.color
      for (const v of g.attributes.position.array) pos.push(v)
      for (const v of g.attributes.normal.array) normal.push(v)
      for (const v of g.attributes.uv.array) uv.push(v)
      for (let i = 0; i < n; i++) color.push(c.r, c.g, c.b)
      for (let i = 0, k = g.index ? g.index.count : n; i < k; i++) index.push(first + (g.index ? g.index.getX(i) : i))
      o.removeFromParent()
    }
    const g = new T.BufferGeometry()
    for (const [name, a, size] of [['position', pos, 3], ['normal', normal, 3], ['uv', uv, 2], ...(plain ? [['color', color, 3]] : [])]) g.setAttribute(name, new T.Float32BufferAttribute(a, size))
    g.setIndex(index)
    const m = plain ? list[0].material.clone() : list[0].material
    if (plain) { m.vertexColors = true; m.color.set('#fff') }
    root.add(mesh(g, m, { cast: list[0].castShadow, receive: list[0].receiveShadow }))
  }
}

// A grid of points from fn(u, v) -> [x, y, z].
export function surface(fn, nu, nv) {
  const pos = [], uv = [], idx = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv)
    if (i < nu && j < nv) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1
      idx.push(a, b, c + 1, a, c + 1, c)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Flat corrugated card in the XY plane, ridges stacked along x or y.
export function corrugated(w, h, mat, axis = 'x', pitch = .075, amp = .018) {
  const n = Math.round((axis === 'x' ? w : h) / pitch) * 6
  const f = (u, v) => [(u - .5) * w, (v - .5) * h, amp * (1 + Math.sin((axis === 'x' ? u * w : v * h) / pitch * Math.PI * 2))]
  return mesh(surface(f, axis === 'x' ? n : 1, axis === 'x' ? 1 : n), mat)
}

// Satin bow lying in the XY plane, shaped like the hand-tied one in the video.
export function bow(color, size = 1) {
  const g = new T.Group(), mat = satin(color)
  const strip = (angle, len, width, loop) => {
    const dx = Math.cos(angle), dy = Math.sin(angle)
    return mesh(surface((u, v) => {
      const k = Math.sin(Math.PI * v)
      const along = loop ? len * Math.pow(k, .8) : len * v
      const wide = loop ? width * (.28 + .72 * Math.pow(k, .8)) : width * (.45 + .55 * Math.min(1, v * 3))
      const lift = loop ? .03 + Math.cos(Math.PI * v) * .075 * Math.sqrt(k) + .05 * k : .012 + .022 * Math.sin(v * 7 + angle) * (1 - v * .4) + .02
      const side = (u - .5) * wide
      const cut = loop ? -side * side * 9 * k : v === 1 ? side * .5 : 0
      const sway = loop ? (v - .5) * .05 : Math.sin(v * 2.6) * .035
      return [dx * (along + cut) - dy * (side + sway), dy * (along + cut) + dx * (side + sway), lift + (loop ? side * .25 : 0)]
    }, 6, 30), mat)
  }
  g.add(strip(1.95, .3, .17, true), strip(.12, .32, .17, true), strip(3.55, .5, .115), strip(-1.0, .5, .115))
  const knot = mesh(new T.SphereGeometry(.05, 14, 10), mat, { z: .055, rz: .4 })
  knot.scale.set(1, 1.15, .75)
  g.add(knot)
  g.scale.setScalar(size)
  return g
}

// Two-ply jute with loose fibres, following a curve.
export function twine(curve, radius = .024, twists = 16) {
  const g = new T.Group()
  const mat = paper(COLOR.jute)
  const frames = curve.computeFrenetFrames(200)
  const at = (t, turn, r) => {
    const i = Math.min(200, Math.round(t * 200)), a = t * twists * Math.PI * 2 + turn
    return curve.getPoint(t).addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r)
  }
  for (const turn of [0, Math.PI]) {
    const pts = Array.from({ length: 201 }, (_, i) => at(i / 200, turn, radius * .55))
    g.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 400, radius * .72, 7), mat))
  }
  const fibres = []
  for (let i = 0; i < 110; i++) {
    const t = rand(.02, .98), a = at(t, rand(0, 6.3), radius)
    const b = a.clone().add(new T.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(rand(.015, .06)))
    fibres.push(a, b)
  }
  g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(fibres), new T.LineBasicMaterial({ color: '#d9b57f', transparent: true, opacity: .75 })))
  return g
}

// Pine garland with a red bow, drawn on the mailbox label, the login tag and the letters.
export function drawGarland(g, x, y, w, s, bowColor = COLOR.red) {
  const greens = ['#2f6b57', '#3f8069', '#24543f', '#5b9480', '#1d4a3a']
  g.save(); g.lineCap = 'round'
  const sprigs = Math.round(w / s * 5.2)
  for (let i = 0; i < sprigs; i++) {
    const px = x + (i + rand()) / sprigs * w, py = y + Math.sin((px - x) / w * Math.PI) * s * .35 + rand(-.32, .32) * s
    g.strokeStyle = greens[Math.floor(rand(0, 5))]
    g.lineWidth = s * .075
    const dir = rand(-.6, .6) + (rand() > .5 ? 0 : Math.PI)
    for (let k = -3; k <= 3; k++) {
      g.beginPath(); g.moveTo(px, py)
      g.lineTo(px + Math.cos(dir + k * .3) * s * .5, py + Math.sin(dir + k * .3) * s * .5)
      g.stroke()
    }
  }
  for (let i = 0; i < w / s * 1.3; i++) {
    g.fillStyle = rand() > .4 ? '#b8283f' : '#d9a441'
    g.beginPath(); g.arc(x + rand(.02, .98) * w, y + s * .2 + rand(-.3, .3) * s, s * rand(.08, .13), 0, 7); g.fill()
  }
  // bow
  g.translate(x + w / 2, y + s * .35); g.scale(s, s)
  const dark = new T.Color(bowColor).multiplyScalar(.55).getStyle()
  for (const m of [-1, 1]) {
    g.save(); g.scale(m, 1)
    g.fillStyle = bowColor
    g.beginPath(); g.moveTo(.05, .05); g.quadraticCurveTo(.25, .75, .62, 1.25); g.lineTo(.42, 1.22); g.lineTo(.36, 1.38); g.quadraticCurveTo(.08, .8, -.04, .1); g.fill()
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(.3, -.75, 1.05, -.7, .95, -.1); g.bezierCurveTo(.9, .45, .3, .3, 0, .05); g.fill()
    g.fillStyle = dark
    g.beginPath(); g.moveTo(.12, -.03); g.bezierCurveTo(.4, -.4, .8, -.4, .76, -.08); g.bezierCurveTo(.7, .2, .35, .12, .12, -.03); g.fill()
    g.restore()
  }
  g.fillStyle = bowColor; g.beginPath(); g.ellipse(0, .02, .16, .2, 0, 0, 7); g.fill()
  g.restore()
}

// The doodled string of lights along the bottom of the label.
export function drawLights(g, x, y, w, s) {
  g.save(); g.lineCap = 'round'
  const wave = px => y + Math.sin((px - x) / s * 1.1) * s * .28
  g.strokeStyle = '#5d6b62'; g.lineWidth = s * .07
  g.beginPath(); for (let px = x; px <= x + w; px += 2) g.lineTo(px, wave(px)); g.stroke()
  const bulbs = ['#cf2f4a', '#2f8f5b', '#d9a441']
  for (let i = 0, px = x + s * .5; px < x + w; i++, px += s * 1.15) {
    g.fillStyle = bulbs[i % 3]
    g.beginPath(); g.ellipse(px, wave(px) + s * .3, s * .15, s * .24, 0, 0, 7); g.fill()
  }
  g.restore()
}

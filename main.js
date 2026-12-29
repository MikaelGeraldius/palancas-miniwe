import * as T from './vendor/three.js'
import { COLOR, paper, mesh, bow, twine, canvas, texture, drawGarland, drawLights } from './paper.js'
import { makeRoom } from './room.js'
import { makeMailbox, HEIGHT } from './mailbox.js'
import { makeLetter } from './letter.js'
import { unlock } from './unlock.js'
import { wake, play } from './sound.js'

const $ = id => document.getElementById(id)
const form = $('tag'), controls = $('controls'), stageEl = $('scene')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const loadLetters = () => fetch('letters.json').then(r => r.ok ? r.json() : Promise.reject(r.status))
let locked = loadLetters()
locked.catch(() => {})

let renderer
try {
  renderer = new T.WebGLRenderer({ canvas: stageEl, antialias: true })
} catch (e) {
  form.remove()
  document.body.insertAdjacentHTML('beforeend', '<p class="notice">This browser cannot show 3D. Please open the link in Chrome or Safari.</p>')
  throw e
}
renderer.toneMapping = T.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.debug.checkShaderErrors = false // checking makes the page wait for every material in turn
renderer.shadowMap.autoUpdate = false
// Full sharpness for reading; the moving scene drops resolution if the device cannot keep up.
const SHARP = Math.min(devicePixelRatio, 2)
let quality = SHARP, slow = 0, shadowAt = 0
renderer.setPixelRatio(quality)
const overlay = new T.CSS3DRenderer()
overlay.domElement.id = 'layer'
stageEl.after(overlay.domElement)

await Promise.all(['Great Vibes', 'Londrina Solid', 'Gochi Hand'].map(f => document.fonts.load(`40px "${f}"`)))

// ---------- time ----------
const ease = {
  out: k => 1 - (1 - k) ** 4,
  in: k => k * k * k,
  both: k => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2,
  line: k => k,
  bounce: k => k < .55 ? (k / .55) ** 2 : 1 - .16 * Math.sin((k - .55) / .45 * Math.PI) ** 2 * (1.4 - k),
}
const tweens = new Set()
const tween = (ms, fn, e = ease.both) => new Promise(done => tweens.add({ ms: calm ? 1 : ms, t: 0, fn, e, done }))
const wait = ms => tween(ms, () => {})

// ---------- scene ----------
const scene = new T.Scene()
scene.background = new T.Color(COLOR.pineDark)
const camera = new T.PerspectiveCamera(35, 1, .1, 40)
scene.add(camera)
const { room, tick } = makeRoom()
scene.add(room)

const mailbox = makeMailbox()
const stage = new T.Group()
stage.add(mailbox.root)
stage.visible = false
scene.add(stage)
const rope = twine(new T.LineCurve3(new T.Vector3(.02, 0, .02), new T.Vector3(.02, 7, .02)), .016, 70)
rope.position.y = HEIGHT + .74
stage.add(rope)

const dim = mesh(new T.PlaneGeometry(30, 30), new T.MeshBasicMaterial({ color: '#1a0d10', transparent: true, opacity: 0, depthWrite: false }), { z: -3.3, cast: false, receive: false })
dim.visible = false
camera.add(dim)

// The login tag: cream card on red card, hanging on twine.
const TAG = { w: 2.12, h: 3.04, y: 1.92, z: .9 }
const tag = new T.Group()
{
  const shape = (w, h, c) => {
    const s = new T.Shape()
    s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2 - c); s.lineTo(w / 2 - c, h / 2); s.lineTo(-w / 2 + c, h / 2); s.lineTo(-w / 2, h / 2 - c); s.closePath()
    const o = new T.Path(); o.absarc(0, h / 2 - .17, .055, 0, Math.PI * 2, true); s.holes.push(o)
    return s
  }
  const { w, h } = TAG
  tag.add(mesh(new T.ExtrudeGeometry(shape(w + .12, h + .12, .4), { depth: .03, bevelEnabled: false }), paper(COLOR.red), { z: -.05 }))
  const face = new T.ShapeGeometry(shape(w, h, .38))
  const uv = face.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + .5, uv.getY(i) / h + .5)
  const art = texture(canvas(1060, 1520, (g, W, H) => {
    g.fillStyle = '#fdf6e4'; g.fillRect(0, 0, W, H)
    drawGarland(g, 130, 212, W - 260, 72)
    drawLights(g, 60, H - 62, W - 120, 46)
  }))
  tag.add(mesh(face, paper('#fff', { map: art, bumpScale: .4, emissive: '#fff', emissiveMap: art, emissiveIntensity: .3 })))
  const v = (y, z) => new T.Vector3(0, y, z)
  tag.add(twine(new T.CatmullRomCurve3([v(h / 2 - .2, -.09), v(h / 2 - .16, .05), v(h / 2 + .1, .05), v(h / 2 + .5, 0), v(6, 0)]), .02, 60))
  tag.position.set(0, TAG.y, TAG.z)
  scene.add(tag)
  const paperForm = new T.CSS3DObject(form)
  paperForm.scale.setScalar(TAG.w / 360)
  paperForm.position.set(0, -.2, .012)
  tag.add(paperForm)
}

// ---------- camera ----------
// A shot says what must fit on screen, so phones and laptops frame the same thing.
const shot = (x, y, z, w, h, tilt) => ({ at: new T.Vector3(x, y, z), w, h, dir: new T.Vector3(0, tilt, 1).normalize() })
const SHOTS = {
  login: shot(0, 1.78, TAG.z, 2.5, 3.9, .03),
  box: shot(0, .62, 0, 2.5, 3.1, .3),
  open: shot(.12, .72, 0, 2.9, 3.0, .4),
}
const HALF_TAN = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
const cam = { from: SHOTS.login, to: SHOTS.login, k: 1 }
const look = new T.Vector2(), lookNow = new T.Vector2()
const eye = s => s.at.clone().addScaledVector(s.dir, Math.max(s.h / 2 / HALF_TAN, s.w / 2 / (HALF_TAN * camera.aspect)))
function moveCamera(to, ms) {
  Object.assign(cam, { from: cam.to, to, k: 0 })
  return tween(ms, k => { cam.k = k })
}
function placeCamera() {
  camera.position.lerpVectors(eye(cam.from), eye(cam.to), cam.k)
  camera.position.x += lookNow.x * .22; camera.position.y -= lookNow.y * .1
  camera.lookAt(new T.Vector3().lerpVectors(cam.from.at, cam.to.at, cam.k))
  camera.updateMatrixWorld()
}

// ---------- the letter ----------
let state = 'login', letter = null, scroll = 0
let yaw = 0, spin = 0, sway = 0, swaySpeed = 0
const DEPTH = 3
const view = () => ({ h: 2 * DEPTH * HALF_TAN, w: 2 * DEPTH * HALF_TAN * camera.aspect })
const inFront = (y, s) => ({ p: camera.localToWorld(new T.Vector3(0, y, -DEPTH)), q: camera.quaternion.clone(), s })
const POSES = {
  inside: () => POSES.along(0),
  outside: () => POSES.along(1.25),
  along: slide => ({
    p: mailbox.root.localToWorld(new T.Vector3(-.12 + slide, .12, 0)),
    q: mailbox.root.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2)),
    s: Math.min(.92, .5 / letter.third),
  }),
  out: t => {
    const { w, h } = view()
    return inFront(h * .06 + (calm ? 0 : Math.sin(t * 1.4) * .012), Math.min(w * .66, h * .5))
  },
  read: () => {
    const { h } = view(), { s, tall } = sheet()
    return inFront(h * .47 - h * .425 - Math.max(0, tall - h * .85) / 2 + scroll, s)
  },
}
function sheet() {
  const { w, h } = view(), s = Math.min(w * .93, h * .85 / 1.4), tall = s * letter.ratio
  return { s, tall, extra: Math.max(0, tall - h * .85) }
}
function send(pose, ms) {
  Object.assign(letter, { from: letter.to, to: pose, k: 0 })
  return tween(ms, k => { letter.k = k })
}
function placeLetter(t) {
  const { root, from, to, k } = letter, a = POSES[from](t), b = POSES[to](t)
  root.position.lerpVectors(a.p, b.p, k)
  root.quaternion.slerpQuaternions(a.q, b.q, k)
  root.scale.setScalar(a.s + (b.s - a.s) * k)
}
const setDim = to => {
  const from = dim.material.opacity
  dim.visible = true
  return tween(600, k => { dim.material.opacity = from + (to - from) * k })
}

// ---------- the story ----------
function hintLine(text) {
  const p = document.createElement('p'), span = document.createElement('span')
  span.textContent = text; p.append(span)
  return p
}
function show(hint, ...buttons) {
  controls.replaceChildren(...(hint ? [hintLine(hint)] : []), ...buttons.map(([text, kind, onclick]) =>
    Object.assign(document.createElement('button'), { type: 'button', textContent: text, className: kind, onclick })))
  controls.hidden = !controls.children.length
}

form.addEventListener('input', () => { $('wrong').textContent = '' })
form.addEventListener('submit', async e => {
  e.preventDefault()
  const button = form.querySelector('button')
  if (state !== 'login' || button.getAttribute('aria-busy') === 'true') return
  wake()
  button.setAttribute('aria-busy', 'true'); button.textContent = 'Looking for your mailbox'
  let friend, failed = false
  try { friend = await unlock(await (locked ??= loadLetters()), form.name.value, form.code.value) } catch { failed = true; locked = null }
  if (friend) await prepare(friend)
  button.removeAttribute('aria-busy'); button.textContent = 'Open my mailbox'
  if (friend) return arrive(friend)
  $('wrong').textContent = failed ? 'No connection. Try again.' : 'Salah kocak'
  play('wrong')
  if (!calm) tween(520, k => { tag.rotation.z = Math.sin(k * Math.PI * 5) * .05 * (1 - k) }, ease.line)
})

// Everything slow happens while the button says "Looking", so no animation has to wait for it.
async function prepare(friend) {
  const label = mailbox.setName(friend.name)
  await wait(1)
  const photo = friend.picture && Object.assign(new Image(), { src: friend.picture })
  if (photo) await photo.decode()
  letter = Object.assign(makeLetter(friend.name, friend.letter, photo), { from: 'inside', to: 'inside', k: 1 })
  if (photo) letter.text = `${letter.text}\nThis letter has a photo. Use "Save as image" to keep it.`.trim()
  letter.root.visible = false
  scene.add(letter.root)
  await wait(1)
  for (const p of [label, ...letter.textures]) { renderer.initTexture(p); await wait(1) }
  await wait(250) // the graphics chip is still catching up
}

async function arrive(friend) {
  state = 'arriving'
  document.activeElement?.blur()
  form.classList.add('gone')
  play('right')
  $('status').textContent = `Hello ${friend.name}. Your mailbox is here.`
  await tween(750, k => { tag.position.y = TAG.y + k * 5 }, ease.in)
  tag.visible = false
  const arriving = moveCamera(SHOTS.box, 1700)
  await wait(350)
  stage.visible = true
  await tween(1050, k => { stage.position.y = 4.6 * (1 - k); yaw = -.42 + (1 - k) * 3.4 }, k => k ** 1.7)
  play('land'); swaySpeed = 3.2
  tween(420, k => { const q = Math.sin(k * Math.PI) * (1 - k) * .16; mailbox.root.scale.set(1 + q * .5, 1 - q, 1 + q * .5) }, ease.line)
  tween(900, k => { rope.position.y = HEIGHT + .74 + k * 7 }, ease.in).then(() => { rope.visible = false })
  await arriving
  state = 'box'
  show('Drag to turn it around', ['Open the mailbox', '', openBox])
}

async function openBox() {
  if (state !== 'box') return
  state = 'opening'; spin = 0
  show()
  const from = yaw, to = -.95 + Math.round((yaw + .95) / (Math.PI * 2)) * Math.PI * 2
  moveCamera(SHOTS.open, 1100)
  await tween(800, k => { yaw = from + (to - from) * k })
  play('door'); swaySpeed = 2
  await tween(850, k => { mailbox.door.rotation.z = -1.55 * k; mailbox.glow.emissiveIntensity = .2 * k }, ease.bounce)
  setDim(.42)
  letter.root.visible = true
  play('slide')
  await send('outside', 620)
  await send('out', 950)
  offer('Your letter from Gege is out.')
}

function offer(message) {
  state = 'out'
  $('status').textContent = message
  show('', ["Gege's letter", '', read])
}

async function read() {
  if (state !== 'out') return
  state = 'unfolding'; scroll = 0
  show()
  setDim(.68)
  play('unfold')
  await Promise.all([send('read', 1000), wait(180).then(() => tween(1150, k => letter.fold(k), ease.line))])
  state = 'read'
  renderer.setPixelRatio(SHARP)
  show(sheet().extra ? 'Drag up to read the rest' : '', ['Put it back', 'plain', putBack], ['Save as image', '', save])
  const reader = $('reader')
  reader.textContent = `Letter from Gege.\n${letter.text}`
  reader.hidden = false; reader.focus({ preventScroll: true })
  await wait(400) // let the letter settle, then make the picture so sharing is instant
  picture()
}

async function putBack() {
  if (state !== 'read') return
  state = 'folding'
  renderer.setPixelRatio(quality)
  show(); $('reader').hidden = true
  play('refold'); setDim(.42)
  const start = scroll
  await Promise.all([tween(800, k => letter.fold(1 - k), ease.line), tween(400, k => { scroll = start * (1 - k) }), wait(250).then(() => send('out', 850))])
  offer('The letter is folded again.')
  controls.querySelector('button').focus({ preventScroll: true })
}

const picture = () => letter.picture ??= new Promise(done => letter.page.toBlob(done, 'image/png'))
async function save() {
  const file = new File([await picture()], 'From Gege.png', { type: 'image/png' })
  // On phones the share sheet can put the picture straight into Photos.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }) } catch (e) { if (e.name === 'AbortError') return }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  $('status').textContent = 'Letter saved as an image.'
}

// ---------- touch, mouse, keys ----------
const ray = new T.Raycaster(), pointer = new T.Vector2()
function hit(e, objects) {
  pointer.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2)
  ray.setFromCamera(pointer, camera)
  return ray.intersectObjects(objects, true)[0]?.object
}
let drag = null
stageEl.addEventListener('pointerdown', e => {
  if (drag) return
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }
  stageEl.setPointerCapture(e.pointerId)
})
stageEl.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') look.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1)
  if (!drag || drag.id !== e.pointerId) {
    if (e.pointerType === 'mouse') stageEl.style.cursor = state === 'box' ? (hit(e, [mailbox.root]) ? 'pointer' : 'grab') : state === 'out' && hit(e, [letter.root]) ? 'pointer' : ''
    return
  }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.hypot(dx, dy)
  if (state === 'box' && drag.far > 6) { spin = dx * .55; yaw += dx * .009; swaySpeed += dx * .012; stageEl.style.cursor = 'grabbing' }
  if (state === 'read') scrollBy(-dy / innerHeight * view().h)
})
const drop = e => {
  if (!drag || drag.id !== e.pointerId) return
  const tapped = drag.far <= 6 && e.type === 'pointerup'
  drag = null
  if (!tapped) return
  if (state === 'box' && hit(e, [mailbox.root])) openBox()
  else if (state === 'out' && hit(e, [letter.root])) read()
}
stageEl.addEventListener('pointerup', drop)
stageEl.addEventListener('pointercancel', drop)
const scrollBy = d => { if (sheet().extra) controls.querySelector('p')?.remove(); scroll = T.MathUtils.clamp(scroll + d, 0, sheet().extra) }
addEventListener('wheel', e => { if (state === 'read') scrollBy(e.deltaY / innerHeight * view().h) }, { passive: true })
addEventListener('keydown', e => {
  if (state === 'read') {
    if (e.key === 'Escape') putBack()
    if (e.key === 'ArrowDown') scrollBy(.15)
    if (e.key === 'ArrowUp') scrollBy(-.15)
  }
  if (state === 'box' && e.key === 'ArrowLeft') spin = -4
  if (state === 'box' && e.key === 'ArrowRight') spin = 4
})

// ---------- run ----------
function resize() {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight, false)
  overlay.setSize(innerWidth, innerHeight)
  tween(1, () => {}) // a resized canvas is blank until it is drawn again
}
// A phone keyboard changes the height; keep the tag still while someone types.
addEventListener('resize', () => { if (!(form.contains(document.activeElement) && matchMedia('(pointer: coarse)').matches)) resize() })
form.addEventListener('focusout', () => setTimeout(() => { if (!form.contains(document.activeElement)) resize() }, 350))
resize()

// Draw one frame with everything in it while the page is still blank. Otherwise the graphics driver
// builds each material the first time it appears, which froze the mailbox drop and the opening.
{
  mailbox.setName('')
  const sample = makeLetter('', '')
  scene.add(sample.root); stage.visible = dim.visible = true
  await renderer.compileAsync(scene, camera)
  renderer.shadowMap.needsUpdate = true
  placeCamera(); sample.root.position.copy(SHOTS.login.at)
  renderer.render(scene, camera)
  const gl = renderer.getContext()
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) // waits until it is really drawn
  scene.remove(sample.root); stage.visible = dim.visible = false
  for (const t of sample.textures) t.dispose()
}

let last = performance.now()
const drawn = { at: 0, scroll: 0, look: new T.Vector2() }
renderer.setAnimationLoop(now => {
  const gap = now - last, dt = Math.min(.1, gap / 1000), t = now / 1000
  last = now
  if (state !== 'read' && gap < 200) slow += (gap - slow) * .04
  if (slow > 25 && quality > SHARP * .6) { quality = Math.max(SHARP * .6, quality * .85); renderer.setPixelRatio(quality); slow = 16 }
  const boxMoves = ['arriving', 'box', 'opening'].includes(state) && (tweens.size || drag || Math.abs(spin) > .05) // the letter casts no shadow
  if (boxMoves || now - shadowAt > 100) { renderer.shadowMap.needsUpdate = true; shadowAt = now }
  for (const w of [...tweens]) {
    w.t = Math.min(1, w.t + dt * 1000 / w.ms)
    w.fn(w.e(w.t))
    if (w.t === 1) { tweens.delete(w); w.done() }
  }
  const typing = form.contains(document.activeElement)
  lookNow.lerp(calm || typing ? new T.Vector2() : look, 1 - Math.exp(-dt * 3))
  if (!drag) { yaw += spin * dt; spin *= Math.exp(-dt * 2.6) }
  swaySpeed += (-sway * 60 - swaySpeed * 3.2) * dt; sway += swaySpeed * dt
  if (!calm) mailbox.loop.rotation.set(sway * .3, 0, T.MathUtils.clamp(sway, -.5, .5))
  mailbox.root.rotation.y = yaw
  if (!calm && tag.visible) {
    const amount = typing ? 0 : 1
    tag.rotation.y += (Math.sin(t * .7) * .07 * amount - tag.rotation.y) * Math.min(1, dt * 4)
  }
  placeCamera()
  tick(t, calm, camera.quaternion)
  stage.updateMatrixWorld()
  if (letter) placeLetter(t)
  // While someone reads, only the stop-motion fire moves, so ten pictures a second look the same.
  const still = state === 'read' && !tweens.size && !drag && scroll === drawn.scroll && lookNow.distanceTo(drawn.look) < .001
  if (still && now - drawn.at < 95) return
  drawn.at = now; drawn.scroll = scroll; drawn.look.copy(lookNow)
  renderer.render(scene, camera)
  if (tag.visible) overlay.render(scene, camera)
})
document.body.classList.add('ready')

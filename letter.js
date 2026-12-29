// A letter on tri-fold paper. One canvas drawing is both the 3D page and the saved picture.
import * as T from './vendor/three.js'
import { COLOR, canvas, texture, paper, surface, mesh, bow, drawGarland, drawLights } from './paper.js'

const W = 1400, SIDE = 130, TOP = 520, BOTTOM = 330
const FONT = '"Gochi Hand"', LEAD = 1.32

function wrapLines(g, text, width) {
  const lines = []
  for (const para of text.split('\n')) {
    let line = ''
    for (let word of para.split(/\s+/)) {
      while (g.measureText(word).width > width) {           // a word longer than the page
        let n = word.length
        while (n > 1 && g.measureText(word.slice(0, n)).width > width) n--
        if (line) { lines.push(line); line = '' }
        lines.push(word.slice(0, n)); word = word.slice(n)
      }
      const next = line ? line + ' ' + word : word
      if (g.measureText(next).width > width) { lines.push(line); line = word } else line = next
    }
    lines.push(line)
  }
  return lines
}

// Short letters get large writing; long ones get smaller writing, then a longer sheet.
export function drawLetter(to, text, photo) {
  const wide = W - SIDE * 2, tall = photo ? wide * photo.height / photo.width : 0
  const probe = canvas(1, 1, () => {}).getContext('2d')
  let size = 88, lines, step
  for (;; size -= 2) {
    probe.font = `${size}px ${FONT}`
    lines = text ? wrapLines(probe, text, wide) : []
    step = size * LEAD
    if (lines.length * step + tall <= W * 1.4 - TOP - BOTTOM || size <= 62) break
  }
  const heightOf = l => l ? step : step * .55
  const body = lines.reduce((n, l) => n + heightOf(l), tall)
  const H = Math.round(Math.max(W * 1.4, body + TOP + BOTTOM))
  return canvas(W, H, g => {
    g.fillStyle = '#fdf8ea'; g.fillRect(0, 0, W, H)
    g.strokeStyle = COLOR.red; g.lineWidth = 5; g.strokeRect(38, 38, W - 76, H - 76)
    drawGarland(g, 80, 108, W - 160, 92, COLOR.red)
    g.textAlign = 'center'; g.fillStyle = '#b3223d'
    let s = 150
    do { g.font = `${s}px "Great Vibes"`; s -= 4 } while (g.measureText(`To ${to}`).width > W - SIDE * 2)
    g.fillText(`To ${to}`, W / 2, 415)
    g.textAlign = 'left'; g.fillStyle = COLOR.ink; g.font = `${size}px ${FONT}`
    let y = TOP + size * .8
    for (const l of lines) { g.fillText(l, SIDE, y); y += heightOf(l) }
    if (photo) g.drawImage(photo, SIDE, y - size * .8, wide, tall)
    g.textAlign = 'right'; g.fillStyle = '#b3223d'; g.font = '104px "Great Vibes"'
    g.fillText('From Gege', W - SIDE, H - 170)
    drawLights(g, 90, H - 95, W - 180, 62)
  })
}

export function makeLetter(to, text, photo) {
  const page = drawLetter(to, text, photo)
  const ratio = page.height / page.width, third = ratio / 3
  const ink = texture(page)
  const front = new T.MeshStandardMaterial({ map: ink, emissiveMap: ink, color: '#444', emissive: '#fff', emissiveIntensity: .86, roughness: 1 })
  const plain = paper('#5a564c', { emissive: '#f1e6cb', emissiveIntensity: .7 })
  const cover = new T.MeshStandardMaterial({
    color: '#444', roughness: 1, emissive: '#fff', emissiveIntensity: .86,
    map: texture(canvas(1000, Math.round(1000 * third), (g, w, h) => {
      g.fillStyle = '#fbf4e1'; g.fillRect(0, 0, w, h)
      g.strokeStyle = COLOR.red; g.lineWidth = 7; g.strokeRect(26, 26, w - 52, h - 52)
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#b3223d'; g.font = '150px "Great Vibes"'
      g.fillText('From Gege', w / 2, h * .72)
    })),
  })
  cover.emissiveMap = cover.map

  // A third of the sheet, y running from y0 to y0 + third, showing rows v0..v0+1/3 of the drawing.
  const panel = (y0, v0, backMat, flip) => {
    const g = new T.Group()
    const f = surface((u, v) => [u - .5, y0 + v * third, 0], 1, 1)
    const uv = f.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) / 3)
    const b = surface((u, v) => [u - .5, y0 + (1 - v) * third, -.002], 1, 1)
    if (!flip) for (let i = 0; i < b.attributes.uv.count; i++) b.attributes.uv.setX(i, 1 - b.attributes.uv.getX(i))
    g.add(mesh(f, front, { cast: false, receive: false }), mesh(b, backMat, { cast: false, receive: false }))
    return g
  }
  const root = new T.Group(), top = new T.Group(), bottom = new T.Group()
  root.add(panel(-third / 2, 1 / 3, plain), top, bottom)
  top.position.y = third / 2; bottom.position.y = -third / 2
  top.add(panel(0, 2 / 3, plain)); bottom.add(panel(-third, 0, cover, true))
  const ribbon = bow(COLOR.red, .27)
  ribbon.position.set(0, -third * .77, -.004); ribbon.rotation.x = Math.PI
  bottom.add(ribbon)

  const letter = {
    root, page, ratio, third, text, textures: [ink, cover.map],
    fold(k) { // 0 folded, 1 open. The bottom flap opens first.
      const ease = x => { x = T.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x) }
      const shut = 1 - ease(k * 1.7)
      bottom.rotation.x = -(Math.PI - .05) * shut - .035
      bottom.position.z = .012 * shut // folded over the top flap, so its crease sits higher
      top.rotation.x = (Math.PI - .041) * (1 - ease(k * 1.7 - .7)) + .035 // never past flat, or the page behind shows through
    },
  }
  letter.fold(0)
  return letter
}

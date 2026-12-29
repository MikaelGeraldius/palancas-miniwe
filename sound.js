// Small paper, twine and bell sounds, made on the spot so there are no audio files.
let ctx
export const wake = () => { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume() }

function noise(at, len, freq, q, vol, type = 'bandpass') {
  const n = Math.ceil(ctx.sampleRate * len), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** .6
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol
  src.connect(f).connect(g).connect(ctx.destination); src.start(ctx.currentTime + at)
}
function tone(at, freq, len, vol, type = 'sine', to = freq) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len)
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .05)
}
const bell = (at, f, v = .07) => { tone(at, f, 1.4, v); tone(at, f * 2.76, .7, v * .35); tone(at, f * 5.4, .3, v * .15) }
const rustle = (at, n, v) => { for (let i = 0; i < n; i++) noise(at + i * .06 + Math.random() * .04, .05 + Math.random() * .09, 2600 + Math.random() * 3800, .8, v * (.5 + Math.random() * .5)) }

const sounds = {
  right: () => [1047, 1319, 1568, 2093].forEach((f, i) => bell(i * .1, f)),
  wrong: () => { tone(0, 190, .16, .16, 'triangle', 130); tone(.15, 150, .24, .16, 'triangle', 90) },
  land: () => { tone(0, 130, .16, .4, 'sine', 55); noise(0, .09, 700, .7, .35); noise(.2, .06, 900, .7, .12) },
  door: () => { noise(0, .05, 1700, 2, .3); for (let i = 0; i < 7; i++) noise(.08 + i * .055, .03, 900 + i * 60, 6, .16); tone(.55, 150, .12, .22, 'sine', 70) },
  slide: () => { noise(0, .5, 3200, .6, .1); bell(.45, 1568, .04); bell(.6, 2093, .04) },
  unfold: () => { rustle(0, 6, .22); rustle(.5, 5, .2) },
  refold: () => rustle(0, 6, .16),
}
export const play = name => { if (ctx) sounds[name]() }

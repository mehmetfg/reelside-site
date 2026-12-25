// The nine colours, exactly as the app has them (spindle: FoldSkin.swift), plus the colour of the page behind each.
export const skins = [
  { id: 'seventyTwo', name: 'Seventy-Two', page: '#f3e6c8', door: 0xebddbe, body: 0x5b3a24, play: 0xe2622a, keys: 0xf1e7d2, print: 'rainbow', inks: ['#7a3b1e', '#d9592b', '#f0a135', '#f3cc62'], plate: 0xc2b494 },
  { id: 'sunbeam', name: 'Sunbeam', page: '#e4402a', door: 0xf9c513, body: 0x34363a, play: 0xe4402a, keys: 0xc9cbcd, print: 'racing', inks: ['#2a2c30', '#f4efe3'], plinth: 0xf2bc14, plate: 0x3a3b3e },
  { id: 'mintCondition', name: 'Mint Condition', page: '#ff9d8c', door: 0xa9e3cb, body: 0x3f5f5a, play: 0xff7f6b, keys: 0xf5fbf6, print: 'confetti', inks: ['#ff7f6b', '#5b6fd8', '#f9cf4a', '#ffffff'], plinth: 0xa9e3cb, plate: 0xc6cfc6 },
  { id: 'lagoon', name: 'Lagoon', page: '#f7941f', door: 0x1a8693, body: 0x2f3033, play: 0xf7941f, keys: 0xe7e5e0, flake: 0.35, print: 'none', inks: [], plate: 0xc6c2b9 },
  { id: 'bubblegum', name: 'Bubblegum', page: '#ffd23f', door: 0xff7db4, body: 0x7a3a68, play: 0xffd23f, keys: 0xfff1f6, print: 'bands', inks: ['#ff3e8e', '#ff9a3d', '#ffe14d'], plinth: 0xff7db4, plate: 0xd6c3cc },
  { id: 'ice', name: 'Ice', page: '#8fd0f2', door: 0xddf1fa, body: 0xc9d7de, play: 0x3ba7e5, keys: 0xf4f9fc, clear: true, print: 'none', inks: [], plinth: 0xf3f6f8, plate: 0xbcc6cc },
  { id: 'neonNight', name: 'Neon Night', page: '#ff4fa0', door: 0x1a1440, body: 0x151226, play: 0x22d7ee, keys: 0x8e86b8, print: 'sunset', inks: ['#ff4fa0', '#ffb13d', '#2be0f2'], plinth: 0x1a1440, plate: 0x3b3560 },
  { id: 'graphite', name: 'Graphite', page: '#c9c6bf', door: 0x55585c, body: 0x232427, play: 0xe0e1e3, keys: 0x9a9ca0, flake: 1, print: 'pinstripes', inks: ['#f7941f'], plinth: 0x1d1e20, plate: 0x6d7075 },
  { id: 'cherry', name: 'Cherry', page: '#f6ead2', door: 0xc4141f, body: 0x2b2526, play: 0xf6efe2, keys: 0xe8e2d6, print: 'pinstripes', inks: ['#f6ead2'], plinth: 0xa9101a, plate: 0xb8b2a7 },
]

/** What is printed on the door: 10 pixels to the millimetre, 70 × 120 mm. */
export function doorPrint(skin) {
  const c = document.createElement('canvas'); c.width = 700; c.height = 1200
  const g = c.getContext('2d'), ink = skin.inks
  const shape = (pts, colour) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = colour; g.fill() }
  switch (skin.print) {
    case 'pinstripes':
      g.strokeStyle = ink[0]
      for (const [inset, width] of [[26, 7], [42, 2.5]]) {
        g.lineWidth = width; g.beginPath(); g.roundRect(inset, inset, 700 - 2 * inset, 1200 - 2 * inset, 46 - inset / 2); g.stroke()
      }
      break
    case 'racing':
      g.fillStyle = ink[0]; g.fillRect(0, 1020, 700, 180); g.fillRect(0, 60, 700, 34); g.fillRect(0, 40, 700, 8)
      g.fillStyle = ink[1]; g.fillRect(0, 998, 700, 12)
      break
    case 'bands':
      ink.forEach((k, i) => { const y = 760 + i * 120; shape([[0, y + 300], [700, y - 180], [700, y - 70], [0, y + 410]], k) })
      shape([[0, 0], [260, 0], [0, 178]], ink[0])
      break
    case 'rainbow':
      ink.forEach((k, i) => {
        const r = 330 - i * 28, x = 18 + i * 27, y = 1165 - i * 27
        g.strokeStyle = k; g.lineWidth = 27.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 1165 - r)
        g.quadraticCurveTo(x, y, 18 + r, y); g.lineTo(700, y); g.stroke()
      })
      break
    case 'sunset': {
      const s = document.createElement('canvas'); s.width = 700; s.height = 300
      const q = s.getContext('2d'), grad = q.createLinearGradient(0, 0, 0, 240); grad.addColorStop(0, ink[1]); grad.addColorStop(1, ink[0])
      q.fillStyle = grad; q.beginPath(); q.arc(350, 30, 220, 0, 7); q.fill()
      for (let i = 0; i < 6; i++) q.clearRect(0, 40 + i * 34, 700, 4 + i * 2.4)
      g.drawImage(s, 0, 0); g.strokeStyle = ink[2]; g.lineWidth = 3; g.beginPath()
      for (let i = 0; i < 7; i++) { const y = 1015 + 185 * (i / 6) ** 1.7; g.moveTo(0, y); g.lineTo(700, y) }
      for (let i = -12; i <= 12; i++) { g.moveTo(350 + i * 34, 1015); g.lineTo(350 + i * 96, 1200) }
      g.stroke(); break
    }
    case 'confetti': {
      let seed = 90
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      for (let i = 0; i < 70; i++) {
        const k = ink[i % ink.length]
        g.save(); g.translate(random() * 700, random() * 1200); g.rotate(random() * 6.28)
        g.fillStyle = g.strokeStyle = k; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.beginPath()
        if (i % 4 === 0) shape([[-17, 13], [17, 13], [0, -17]], k)
        else if (i % 4 === 1) { g.arc(0, 0, 13, 0, 7); g.stroke() }
        else if (i % 4 === 2) { g.moveTo(-36, 0); for (let n = 1; n < 5; n++) g.lineTo(-36 + n * 18, n % 2 ? -16 : 0); g.stroke() }
        else g.fillRect(-24, -5, 48, 10)
        g.restore()
      }
    }
  }
  return c
}

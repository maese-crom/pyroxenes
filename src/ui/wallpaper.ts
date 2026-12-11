/** Patrón de garabatos original, al estilo del fondo por defecto de WhatsApp. */

// Dibujos en una caja de 24×24, sólo trazo.
const D = {
  heart: 'M12 20s-7-4.4-7-9.5A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.5C19 15.6 12 20 12 20z',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z',
  cloud: 'M7 18h10a4 4 0 0 0 .6-8 5.5 5.5 0 0 0-10.6-1A4.5 4.5 0 0 0 7 18z',
  note: 'M9 18a2.5 2.5 0 1 1-2.5-2.5H9V5l9-2v12a2.5 2.5 0 1 1-2.5-2.5H18',
  moon: 'M17 15.5A7 7 0 0 1 9.5 4 8 8 0 1 0 20 14a7 7 0 0 1-3 1.5z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  cup: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3c0 2 2 2 2 4M12 3c0 2 2 2 2 4',
  plane: 'M3 11l18-8-6 18-3-7zM12 14l9-11',
  smile: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 14.5s1.3 2 3.5 2 3.5-2 3.5-2M9 9.5h.01M15 9.5h.01',
  umbrella: 'M3 12a9 9 0 0 1 18 0zM12 12v6a2 2 0 0 0 4 0',
  leaf: 'M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l9-9',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  phone: 'M7 3h4l1.5 4.5-2.5 1.5a11 11 0 0 0 5 5l1.5-2.5L21 13v4a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2z',
  gift: 'M4 10h16v3H4zM5 13h14v8H5zM12 10v11M12 10S9 4 7 6s5 4 5 4zM12 10s3-6 5-4-5 4-5 4z',
  balloon: 'M12 3a6 6 0 0 0-6 6c0 4 6 8 6 8s6-4 6-8a6 6 0 0 0-6-6zM12 17c-1 2 1 3 0 5',
  bolt: 'M13 2L5 14h6l-1 8 8-12h-6z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z',
  pencil: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  mail: 'M3 6h18v12H3zM3 6l9 7 9-7',
  flower: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 9V4M12 15v5M9 12H4M15 12h5M9.9 9.9 6.3 6.3M14.1 14.1l3.6 3.6M9.9 14.1l-3.6 3.6M14.1 9.9l3.6-3.6',
  game: 'M6 9h12a3 3 0 0 1 3 3v2a3 3 0 0 1-5 2l-1-1H9l-1 1a3 3 0 0 1-5-2v-2a3 3 0 0 1 3-3zM8 11v3M6.5 12.5h3M15 12h.01M17 13.5h.01',
}

type Name = keyof typeof D
const LAYOUT: [Name, number, number, number, number][] = [
  // [dibujo, x, y, rotación, escala]
  ['heart', 10, 12, -12, 1.1],
  ['note', 70, 6, 10, 1],
  ['cloud', 130, 18, 0, 1.2],
  ['star', 200, 8, 15, 1],
  ['smile', 250, 50, -8, 1],
  ['camera', 26, 70, 8, 1.1],
  ['moon', 96, 62, -20, 1],
  ['cup', 160, 78, 6, 1.1],
  ['leaf', 220, 104, 30, 1],
  ['plane', 8, 132, -15, 1.1],
  ['bolt', 72, 120, 12, 1],
  ['gift', 120, 136, -6, 1.1],
  ['phone', 186, 150, 10, 1],
  ['sun', 248, 168, 0, 1.1],
  ['umbrella', 38, 190, 14, 1.1],
  ['clock', 100, 196, -10, 1],
  ['headphones', 160, 214, 8, 1.1],
  ['balloon', 216, 230, -12, 1.1],
  ['pencil', 4, 250, 20, 1],
  ['mail', 66, 254, -6, 1],
  ['flower', 126, 268, 12, 1],
  ['game', 260, 274, -10, 1.1],
]

const cache = new Map<string, string>()

export function doodleUrl(color: string): string {
  const hit = cache.get(color)
  if (hit) return hit
  const SIZE = 300
  const shapes = LAYOUT.map(([n, x, y, r, s]) => {
    const tr = `translate(${x} ${y}) rotate(${r} 12 12) scale(${s})`
    // Repetimos los que tocan el borde para que el mosaico no tenga cortes.
    const copies = [[0, 0]]
    if (x + 28 > SIZE) copies.push([-SIZE, 0])
    if (y + 28 > SIZE) copies.push([0, -SIZE])
    return copies.map(([dx, dy]) => `<path transform="translate(${dx} ${dy}) ${tr}" d="${D[n]}"/>`).join('')
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}"><g fill="none" stroke="${color}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${shapes}</g></svg>`
  const url = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`
  cache.set(color, url)
  return url
}

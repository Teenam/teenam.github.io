// Pixel sprites, one texel per dither cell. '.' is clear; 1–3 index the sprite's own palette.
// The film ships are fan pixel art; credits are in the page (see #credits).
// mode: 0 fixed, 1 turns to face where it flies (top views), 2 mirrors left/right (side views)

export type Sprite = { name: string; credit?: string; mode: 0 | 1 | 2; colors: [string, string, string]; rows: string[] };

export const CELL_W = 16, CELL_H = 13;

export const SPRITES: Sprite[] = [
  {
    name: 'X-wing', credit: 'Star Wars, Lucasfilm', mode: 1, colors: ['#D24A3A', '#E9E6DF', '#FF8A3D'],
    rows: [
      '2222222.........',
      '.2112...........',
      '..222...........',
      '...22...........',
      '..33222222......',
      '3332222222222222',
      '..33222222......',
      '...22...........',
      '..222...........',
      '.2112...........',
      '2222222.........',
    ],
  },
  {
    name: 'Millennium Falcon', credit: 'Star Wars, Lucasfilm', mode: 1, colors: ['#6D727C', '#B9BCC2', '#E9EEF5'],
    rows: [
      '....22222.......',
      '..222222222..33.',
      '.2222222222223..',
      '.222221112222222',
      '2222211111222222',
      '22222111112222..',
      '2222211111222...',
      '22222111112222..',
      '2222211111222222',
      '.222221112222222',
      '.22222222222....',
      '..222222222.....',
      '....22222.......',
    ],
  },
  {
    name: 'TIE fighter', credit: 'Star Wars, Lucasfilm', mode: 0, colors: ['#9AA0AA', '#C7CBD2', '#30343D'],
    rows: [
      '11.........11',
      '111.......111',
      '131.......131',
      '131..222..131',
      '131.22222.131',
      '1311223221131',
      '131.22222.131',
      '131..222..131',
      '131.......131',
      '111.......111',
      '11.........11',
    ],
  },
  {
    name: 'USS Enterprise', credit: 'Star Trek, Paramount', mode: 2, colors: ['#A9AEB8', '#DADDE2', '#D9503F'],
    rows: [
      '1111113.........',
      '..1..1...222222.',
      '...1.1..22222222',
      '...22222.1......',
      '..2222222.......',
      '...22222........',
    ],
  },
  {
    name: 'Planet Express Ship', credit: 'Futurama, 20th Television', mode: 2, colors: ['#C8452F', '#4CAF62', '#A8DCEA'],
    rows: [
      '...11...........',
      '...111..........',
      '.2222222222.....',
      '22222222223333..',
      '222222222222332.',
      '2222222222222222',
      '.22222222222222.',
      '...1......1.....',
    ],
  },
  {
    name: 'Discovery One', credit: '2001: A Space Odyssey, Warner Bros.', mode: 2, colors: ['#A7ABB3', '#E8E8E4', '#2A2F38'],
    rows: [
      '...........222..',
      '11.........2222.',
      '111111111112232.',
      '11.........2222.',
      '...........222..',
    ],
  },
  {
    name: 'satellite', mode: 0, colors: ['#6F8FD8', '#F1E9DA', '#FF8A3D'],
    rows: [
      '11.2.11',
      '1122211',
      '11.3.11',
    ],
  },
];
export const SATELLITE = SPRITES.length - 1;

/** All sprites side by side in one R8 texture: value = palette index × 64. */
export function spriteAtlas(): { data: Uint8Array; w: number; h: number; sizes: number[] } {
  const w = CELL_W * SPRITES.length, h = CELL_H;
  const data = new Uint8Array(w * h);
  const sizes: number[] = [];
  SPRITES.forEach((s, k) => {
    s.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch !== '.') data[y * w + k * CELL_W + x] = +ch * 64;
    }));
    sizes.push(Math.max(...s.rows.map((r) => r.length)), s.rows.length);
  });
  return { data, w, h, sizes };
}

// ---- 5×7 capitals for the planet labels, one row of 5 bits per number
const GLYPHS: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
};
export const LABEL_H = 9; // 7 rows plus a one-texel outline above and below

/** One row per label: 255 = letter, 100 = dark outline so names read over anything. */
export function labelAtlas(names: string[]): { data: Uint8Array; w: number; h: number; widths: number[] } {
  const widths = names.map((n) => n.length * 6 + 1);
  const w = Math.max(...widths), h = LABEL_H * names.length;
  const data = new Uint8Array(w * h);
  names.forEach((n, i) => {
    [...n.toUpperCase()].forEach((ch, c) => (GLYPHS[ch] || []).forEach((bits, y) => {
      for (let x = 0; x < 5; x++) if (bits & (16 >> x)) data[(i * LABEL_H + y + 1) * w + c * 6 + x + 1] = 255;
    }));
  });
  // outline: any clear texel touching a letter
  const out = data.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[y * w + x]) continue;
    const row = (y / LABEL_H) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx;
      if (xx >= 0 && xx < w && ((yy / LABEL_H) | 0) === row && yy >= 0 && yy < h && data[yy * w + xx] === 255) out[y * w + x] = 100;
    }
  }
  return { data: out, w, h, widths };
}

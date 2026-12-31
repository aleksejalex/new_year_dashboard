// The launch clock: flat square cells on black, like a terminal clock or the big board at a rocket launch.
import { sheet } from './draw.js';
const FONT = {
  0: '01110100011000110001100011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100110010001000011111', 3: '01110100010000100110000011000101110',
  4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '01110100001000011110100011000101110', 7: '11111000010001000100010000100001000',
  8: '01110100011000101110100011000101110', 9: '01110100011000101111000010000101110',
};
export const COLOR = '#ffb000';
const OFF = 'rgba(255,176,0,.075)';
const boards = new Map();                                // several boards at once: one per line on upright screens

/** Draws text of digits and colons centred at cx, cy with cells of the given size. Returns the left x of every character. */
export function board(ctx, text, cx, cy, cell, dt, id = 0) {
  if (!boards.has(id)) boards.set(id, { shape: '', gridKey: '' }); const B = boards.get(id);
  const w = [...text].map(c => c === ':' ? 1 : 5), cols = w.reduce((a, b) => a + b + 1, -1), key = cols + '|' + w.join('');
  if (key !== B.shape) { B.shape = key; B.heat = new Float32Array(cols * 7); } const heat = B.heat;
  const on = new Uint8Array(cols * 7), at = []; let c0 = 0;
  [...text].forEach((ch, i) => {
    at.push(cx + (c0 - cols / 2) * cell);
    if (ch === ':') on[2 * cols + c0] = on[4 * cols + c0] = 1;
    else for (let k = 0; k < 35; k++) if (FONT[ch][k] === '1') on[Math.floor(k / 5) * cols + c0 + k % 5] = 1;
    c0 += w[i] + 1;
  });
  const s = Math.round(cell * .86), x0 = Math.round(cx - cols * cell / 2), y0 = Math.round(cy - 3.5 * cell);
  const gk = [key, cell, cols].join();
  if (gk !== B.gridKey) {                                  // the dark cells never change, so they are drawn once
    B.gridKey = gk; B.grid = sheet(cols * cell, 7 * cell); const g = B.grid.getContext('2d'); g.fillStyle = OFF; c0 = 0;
    w.forEach(n => { for (let x = 0; x < n; x++) for (let y = 0; y < 7; y++) if (n > 1 || y === 2 || y === 4) g.fillRect(Math.round((c0 + x) * cell), Math.round(y * cell), s, s); c0 += n + 1; });
  }
  ctx.drawImage(B.grid, x0, y0); ctx.fillStyle = COLOR;
  const fade = Math.exp(-dt * 11);                       // cells that go dark glow on for a moment
  for (let i = 0; i < heat.length; i++) {
    heat[i] = on[i] ? 1 : heat[i] * fade; if (heat[i] < .03) continue;
    ctx.globalAlpha = heat[i]; ctx.fillRect(x0 + Math.round(i % cols * cell), y0 + Math.round(Math.floor(i / cols) * cell), s, s);
  }
  ctx.globalAlpha = 1; return at;
}
/** A row of cells filled up to q (0 to 1). The cell in progress is partly lit. */
export function bar(ctx, x, y, width, height, count, q) {
  const step = width / count, s = Math.round(step * .8);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = OFF; ctx.fillRect(Math.round(x + i * step), y, s, height);
    const a = Math.min(1, Math.max(0, q * count - i)); if (a) { ctx.globalAlpha = a; ctx.fillStyle = COLOR; ctx.fillRect(Math.round(x + i * step), y, s, height); ctx.globalAlpha = 1; }
  }
}

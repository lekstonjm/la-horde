// Génère les icônes PWA à partir du sprite du marcheur.
// Usage : node tools/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PAL, SPRITES, spriteSize } from '../js/sprites.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = px(x, y);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function icon(size, fill) {
  const frames = SPRITES.rampant;
  const f = frames[0];
  const { w, h } = spriteSize(frames);
  const box = Math.max(w, h) + 2;
  const scale = Math.floor((size * fill) / box);
  const ox = Math.floor((size - w * scale) / 2), oy = Math.floor((size - h * scale) / 2);
  const bg = hex("#050814"), glow = hex("#3d0a0f");
  return png(size, (x, y) => {
    const sx = Math.floor((x - ox) / scale), sy = Math.floor((y - oy) / scale);
    if (sx >= 0 && sy >= 0 && sy < h && x >= ox && y >= oy) {
      const ch = f[sy][sx];
      if (ch && ch !== '.') return hex(PAL[ch]);
    }
    const d = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
    return d < 0.8 ? glow.map((c, i) => Math.round(c + (bg[i] - c) * d / 0.8)) : bg;
  });
}

writeFileSync(new URL('../icons/icon-192.png', import.meta.url), icon(192, 0.8));
writeFileSync(new URL('../icons/icon-512.png', import.meta.url), icon(512, 0.8));
writeFileSync(new URL('../icons/icon-maskable-512.png', import.meta.url), icon(512, 0.55));
console.log('icônes générées');

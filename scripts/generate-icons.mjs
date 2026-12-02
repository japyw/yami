import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const ICONS_DIR = resolve(process.cwd(), 'icons');
mkdirSync(ICONS_DIR, { recursive: true });

// Precompute CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function blend(dst, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a));
  const outA = alpha + dst[3] * (1 - alpha);
  if (outA <= 0) return [0, 0, 0, 0];
  return [
    (r * alpha + dst[0] * dst[3] * (1 - alpha)) / outA,
    (g * alpha + dst[1] * dst[3] * (1 - alpha)) / outA,
    (b * alpha + dst[2] * dst[3] * (1 - alpha)) / outA,
    outA,
  ];
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x1 - x2, y1 - y2);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Render icon with 4x4 supersampling in normalized [-1, 1] space
function renderIcon(size, sampleFn) {
  const buf = Buffer.alloc(size * size * 4);
  const ss = 4;
  const inv = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = ((x + (sx + 0.5) / ss) / size) * 2 - 1;
          const ny = ((y + (sy + 0.5) / ss) / size) * 2 - 1;
          const [sr, sg, sb, sa] = sampleFn(nx, ny);
          r += sr * sa;
          g += sg * sa;
          b += sb * sa;
          a += sa;
        }
      }
      const outA = a * inv;
      const idx = (y * size + x) * 4;
      if (outA > 0) {
        buf[idx] = Math.round(Math.min(255, (r * inv) / outA));
        buf[idx + 1] = Math.round(Math.min(255, (g * inv) / outA));
        buf[idx + 2] = Math.round(Math.min(255, (b * inv) / outA));
        buf[idx + 3] = Math.round(Math.min(255, outA * 255));
      }
    }
  }
  return encodePng(size, size, buf);
}

function sampleMoon(x, y) {
  let col = [0, 0, 0, 0];
  const r = Math.hypot(x, y);

  // Circular badge with subtle border so it stays visible on both light and dark toolbars
  if (r <= 0.92) {
    col = blend(col, 24, 24, 27, 1);
  }
  if (r >= 0.84 && r <= 0.92) {
    col = blend(col, 82, 82, 91, 0.85);
  }

  // Crescent formed by subtracting an offset circle
  const dMain = dist(x, y, -0.04, 0.02);
  const dCut = dist(x, y, 0.24, -0.18);
  if (dMain <= 0.52 && dCut >= 0.43) {
    col = blend(col, 244, 244, 245, 1);
  }
  return col;
}

function sampleSun(x, y) {
  let col = [0, 0, 0, 0];
  const r = Math.hypot(x, y);

  if (r <= 0.92) {
    col = blend(col, 250, 250, 250, 1);
  }
  if (r >= 0.84 && r <= 0.92) {
    col = blend(col, 161, 161, 170, 0.85);
  }

  if (r <= 0.30) {
    col = blend(col, 217, 119, 6, 1);
  }

  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const ax = Math.cos(angle) * 0.44;
    const ay = Math.sin(angle) * 0.44;
    const bx = Math.cos(angle) * 0.66;
    const by = Math.sin(angle) * 0.66;
    if (distToSegment(x, y, ax, ay, bx, by) <= 0.068) {
      col = blend(col, 217, 119, 6, 1);
    }
  }
  return col;
}

for (const size of SIZES) {
  writeFileSync(resolve(ICONS_DIR, `moon-${size}.png`), renderIcon(size, sampleMoon));
  writeFileSync(resolve(ICONS_DIR, `sun-${size}.png`), renderIcon(size, sampleSun));
}

console.log(`Generated ${SIZES.length * 2} icons in icons/`);

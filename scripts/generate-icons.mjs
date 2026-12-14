// Generates crisp anti-aliased PNG icons for Chrome MV3 manifest (16, 32, 48, 128)
// Uses pure Node zlib (zero external image library dependencies).
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const outDir = resolve(import.meta.dirname, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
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
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function samplePixel(nx, ny) {
  // Normalized coords in [-1, 1]
  // Rounded squircle background in deep forest pine (#163026) with calm leaf-sage shield + amber iris
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const corner = Math.pow(Math.max(0, ax - 0.52), 2) + Math.pow(Math.max(0, ay - 0.52), 2);
  if (ax > 0.92 || ay > 0.92 || corner > 0.16) {
    return [0, 0, 0, 0];
  }

  // Soft inner border glow
  const rBg = 22, gBg = 48, bBg = 38;

  // Shield silhouette inside [-0.56, 0.56] x [-0.62, 0.64]
  const sx = Math.abs(nx) / 0.54;
  const inShieldTop = ny >= -0.58 && ny <= 0.05 && sx <= 1.0;
  const shieldBottomCurve = ny > 0.05 && ny <= 0.62 && sx <= Math.sqrt(Math.max(0, 1 - Math.pow((ny - 0.05) / 0.57, 1.8)));

  if (inShieldTop || shieldBottomCurve) {
    // Eye / focus arc in the center of the shield
    const ey = (ny + 0.04) * 1.6;
    const ex = nx;
    const eyeDist = Math.sqrt(ex * ex + ey * ey);

    if (eyeDist < 0.14) {
      // Warm amber pupil (#E59A2B)
      return [229, 154, 43, 255];
    }
    if (eyeDist < 0.27 && Math.abs(ey) < 0.21) {
      // Dark pine ring
      return [22, 48, 38, 255];
    }
    // Crisp warm alabaster shield (#F7F5F0)
    return [247, 245, 240, 255];
  }

  return [rBg, gBg, bBg, 255];
}

for (const size of SIZES) {
  const rgba = Buffer.alloc(size * size * 4);
  const sub = 4; // 4x4 supersampling for crisp edges
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const nx = ((x + (sx + 0.5) / sub) / size) * 2 - 1;
          const ny = ((y + (sy + 0.5) / sub) / size) * 2 - 1;
          const [pr, pg, pb, pa] = samplePixel(nx, ny);
          r += pr * (pa / 255);
          g += pg * (pa / 255);
          b += pb * (pa / 255);
          a += pa;
        }
      }
      const samples = sub * sub;
      const idx = (y * size + x) * 4;
      const avgA = a / samples;
      if (avgA > 0) {
        rgba[idx] = Math.round((r / samples) / (avgA / 255));
        rgba[idx + 1] = Math.round((g / samples) / (avgA / 255));
        rgba[idx + 2] = Math.round((b / samples) / (avgA / 255));
      }
      rgba[idx + 3] = Math.round(avgA);
    }
  }
  writeFileSync(resolve(outDir, `icon${size}.png`), encodePNG(size, size, rgba));
}

console.log(`✓ Generated extension icons (${SIZES.join(', ')}px)`);

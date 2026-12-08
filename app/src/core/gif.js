// Minimal animated GIF encoder (GIF89a), written for this project.
// Colors are reduced to a fixed 6x7x6 RGB palette with 4x4 ordered
// dithering, then each frame is LZW-compressed.

const R_LEVELS = 6;
const G_LEVELS = 7;
const B_LEVELS = 6;
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function buildPalette() {
  const palette = Buffer.alloc(256 * 3);
  let i = 0;
  for (let r = 0; r < R_LEVELS; r++) {
    for (let g = 0; g < G_LEVELS; g++) {
      for (let b = 0; b < B_LEVELS; b++) {
        palette[i++] = Math.round((r * 255) / (R_LEVELS - 1));
        palette[i++] = Math.round((g * 255) / (G_LEVELS - 1));
        palette[i++] = Math.round((b * 255) / (B_LEVELS - 1));
      }
    }
  }
  return palette; // 252 colors used, the last 4 entries stay black
}
const PALETTE = buildPalette();

function level(value, levels, threshold) {
  const scaled = (value / 255) * (levels - 1) + threshold;
  return Math.min(levels - 1, Math.max(0, Math.floor(scaled)));
}

// RGBA pixels -> palette indices.
export function quantize({ width, height, data }) {
  const out = Buffer.alloc(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const t = (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      const r = level(data[i * 4], R_LEVELS, t);
      const g = level(data[i * 4 + 1], G_LEVELS, t);
      const b = level(data[i * 4 + 2], B_LEVELS, t);
      out[i] = (r * G_LEVELS + g) * B_LEVELS + b;
    }
  }
  return out;
}

// Variable-width LZW as specified for GIF, minimum code size 8.
export function lzw(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const bytes = [];
  let bitBuffer = 0;
  let bitCount = 0;
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let dict = new Map();

  const write = (code) => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      bytes.push(bitBuffer & 0xff);
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  };

  write(clearCode);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 256 + k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    write(prefix);
    if (nextCode < 4096) {
      dict.set(key, nextCode++);
      if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
    } else {
      write(clearCode);
      dict = new Map();
      codeSize = minCodeSize + 1;
      nextCode = endCode + 1;
    }
    prefix = k;
  }
  write(prefix);
  write(endCode);
  if (bitCount > 0) bytes.push(bitBuffer & 0xff);
  return Buffer.from(bytes);
}

function subBlocks(data) {
  const parts = [];
  for (let i = 0; i < data.length; i += 255) {
    const chunk = data.subarray(i, i + 255);
    parts.push(Buffer.from([chunk.length]), chunk);
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}

// frames: [{ width, height, data: RGBA }], all the same size.
// delayCs: delay between frames in hundredths of a second. Loops forever.
export function encodeGif(frames, { delayCs = 15 } = {}) {
  const { width, height } = frames[0];
  const header = Buffer.alloc(13);
  header.write('GIF89a', 0, 'latin1');
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  header[10] = 0xf7; // global color table, 8 bits per channel, 256 entries
  header[11] = 0;
  header[12] = 0;

  const loop = Buffer.from([0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0', 'latin1'), 0x03, 0x01, 0x00, 0x00, 0x00]);

  const parts = [header, PALETTE, loop];
  for (const frame of frames) {
    if (frame.width !== width || frame.height !== height) throw new Error('All frames must have the same size.');
    const gce = Buffer.from([0x21, 0xf9, 0x04, 0x04, delayCs & 0xff, delayCs >> 8, 0x00, 0x00]);
    const descriptor = Buffer.alloc(10);
    descriptor[0] = 0x2c;
    descriptor.writeUInt16LE(0, 1);
    descriptor.writeUInt16LE(0, 3);
    descriptor.writeUInt16LE(width, 5);
    descriptor.writeUInt16LE(height, 7);
    descriptor[9] = 0;
    parts.push(gce, descriptor, Buffer.from([8]), subBlocks(lzw(quantize(frame))));
  }
  parts.push(Buffer.from([0x3b]));
  return Buffer.concat(parts);
}

// Halves an RGBA image (2x2 box filter, alpha-weighted).
export function halve({ width, height, data }) {
  const w = width >> 1;
  const h = height >> 1;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0; let g = 0; let b = 0; let a = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = ((y * 2 + dy) * width + (x * 2 + dx)) * 4;
        const alpha = data[i + 3];
        r += data[i] * alpha; g += data[i + 1] * alpha; b += data[i + 2] * alpha; a += alpha;
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round(a / 4);
    }
  }
  return { width: w, height: h, data: out };
}

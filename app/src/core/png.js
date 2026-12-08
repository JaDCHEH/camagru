import zlib from 'node:zlib';

// Minimal PNG codec on top of node:zlib (our replacement for PHP's GD).
// decode() accepts 8-bit, non-interlaced PNGs of any color type and always
// returns RGBA pixels. encode() writes 8-bit RGBA PNGs.

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export class PngError extends Error {}

export function decode(buffer, { maxWidth = 4096, maxHeight = 4096 } = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 45 || !buffer.subarray(0, 8).equals(SIGNATURE)) {
    throw new PngError('Not a PNG file.');
  }

  let pos = 8;
  let header = null;
  let palette = null;
  let transparency = null;
  const idat = [];
  let ended = false;

  while (pos + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(pos);
    if (pos + 12 + length > buffer.length) throw new PngError('Truncated PNG chunk.');
    const type = buffer.toString('latin1', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    const crc = buffer.readUInt32BE(pos + 8 + length);
    if (zlib.crc32(buffer.subarray(pos + 4, pos + 8 + length)) !== crc) throw new PngError('Corrupted PNG chunk.');
    pos += 12 + length;

    if (type === 'IHDR') {
      if (header || length !== 13) throw new PngError('Invalid PNG header.');
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        compression: data[10],
        filter: data[11],
        interlace: data[12],
      };
    } else if (!header) {
      throw new PngError('PNG header missing.');
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      transparency = data;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      ended = true;
      break;
    }
  }

  if (!header || !ended || idat.length === 0) throw new PngError('Incomplete PNG file.');
  const { width, height, bitDepth, colorType, compression, filter, interlace } = header;
  if (width < 1 || height < 1 || width > maxWidth || height > maxHeight) throw new PngError('PNG dimensions not allowed.');
  if (bitDepth !== 8 || !(colorType in CHANNELS) || compression !== 0 || filter !== 0 || interlace !== 0) {
    throw new PngError('Unsupported PNG format.');
  }
  if (colorType === 3 && !palette) throw new PngError('PNG palette missing.');

  const channels = CHANNELS[colorType];
  const stride = width * channels;
  const expected = (stride + 1) * height;
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expected + 1 });
  } catch {
    throw new PngError('Corrupted PNG data.');
  }
  if (raw.length !== expected) throw new PngError('Corrupted PNG data.');

  const pixels = unfilter(raw, width, height, channels);
  return { width, height, data: toRgba(pixels, width, height, colorType, palette, transparency) };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function unfilter(raw, width, height, bpp) {
  const stride = width * bpp;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const type = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    const prev = dst - stride;
    for (let x = 0; x < stride; x++) {
      const value = raw[src + x];
      const left = x >= bpp ? out[dst + x - bpp] : 0;
      const up = y > 0 ? out[prev + x] : 0;
      const upLeft = y > 0 && x >= bpp ? out[prev + x - bpp] : 0;
      let result;
      switch (type) {
        case 0: result = value; break;
        case 1: result = value + left; break;
        case 2: result = value + up; break;
        case 3: result = value + ((left + up) >> 1); break;
        case 4: result = value + paeth(left, up, upLeft); break;
        default: throw new PngError('Invalid PNG filter.');
      }
      out[dst + x] = result & 0xff;
    }
  }
  return out;
}

function toRgba(px, width, height, colorType, palette, trns) {
  const count = width * height;
  if (colorType === 6) return px;
  const out = Buffer.alloc(count * 4);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    if (colorType === 2) {
      out[o] = px[i * 3]; out[o + 1] = px[i * 3 + 1]; out[o + 2] = px[i * 3 + 2]; out[o + 3] = 255;
      if (trns && trns.length >= 6 && px[i * 3] === trns[1] && px[i * 3 + 1] === trns[3] && px[i * 3 + 2] === trns[5]) out[o + 3] = 0;
    } else if (colorType === 0) {
      out[o] = out[o + 1] = out[o + 2] = px[i]; out[o + 3] = trns && trns.length >= 2 && px[i] === trns[1] ? 0 : 255;
    } else if (colorType === 4) {
      out[o] = out[o + 1] = out[o + 2] = px[i * 2]; out[o + 3] = px[i * 2 + 1];
    } else {
      const idx = px[i];
      if (idx * 3 + 2 >= palette.length) throw new PngError('Invalid PNG palette index.');
      out[o] = palette[idx * 3]; out[o + 1] = palette[idx * 3 + 1]; out[o + 2] = palette[idx * 3 + 2];
      out[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  }
  return out;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

// Encodes RGBA pixels. Each row uses the filter with the smallest sum of
// absolute values, the usual heuristic for good compression.
export function encode({ width, height, data }) {
  const stride = width * 4;
  const filtered = Buffer.alloc((stride + 1) * height);
  const candidate = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    let bestType = 0;
    let bestSum = Infinity;
    let best = null;
    for (let type = 0; type <= 4; type++) {
      let sum = 0;
      for (let x = 0; x < stride; x++) {
        const left = x >= 4 ? data[row + x - 4] : 0;
        const up = y > 0 ? data[row - stride + x] : 0;
        const upLeft = y > 0 && x >= 4 ? data[row - stride + x - 4] : 0;
        const predictor = type === 0 ? 0 : type === 1 ? left : type === 2 ? up : type === 3 ? (left + up) >> 1 : paeth(left, up, upLeft);
        const value = (data[row + x] - predictor) & 0xff;
        candidate[x] = value;
        sum += value < 128 ? value : 256 - value;
      }
      if (sum < bestSum) {
        bestSum = sum;
        bestType = type;
        best = Buffer.from(candidate);
      }
    }
    filtered[y * (stride + 1)] = bestType;
    best.copy(filtered, y * (stride + 1) + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(filtered, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Draws `top` over `bottom` (same size) with standard alpha blending.
// The result is fully opaque.
export function composite(bottom, top) {
  if (bottom.width !== top.width || bottom.height !== top.height) throw new PngError('Image sizes differ.');
  const out = Buffer.alloc(bottom.data.length);
  const b = bottom.data;
  const t = top.data;
  for (let i = 0; i < out.length; i += 4) {
    const a = t[i + 3];
    const inv = 255 - a;
    out[i] = Math.round((t[i] * a + b[i] * inv) / 255);
    out[i + 1] = Math.round((t[i + 1] * a + b[i + 1] * inv) / 255);
    out[i + 2] = Math.round((t[i + 2] * a + b[i + 2] * inv) / 255);
    out[i + 3] = 255;
  }
  return { width: bottom.width, height: bottom.height, data: out };
}

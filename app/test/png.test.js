import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { decode, encode, composite, PngError } from '../src/core/png.js';

const overlayPath = new URL('../public/overlays/sunglasses.png', import.meta.url);

test('encode/decode round-trips RGBA pixels', () => {
  const width = 7;
  const height = 5;
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i++) data[i] = (i * 37 + 11) & 0xff;
  const back = decode(encode({ width, height, data }));
  assert.equal(back.width, width);
  assert.equal(back.height, height);
  assert.deepEqual(back.data, data);
});

test('decodes the real overlay files (made by another encoder)', () => {
  const img = decode(fs.readFileSync(overlayPath));
  assert.equal(img.width, 640);
  assert.equal(img.height, 480);
  // Corner is transparent, a lens pixel is dark and opaque.
  assert.equal(img.data[3], 0);
  const lens = (210 * 640 + 240) * 4;
  assert.ok(img.data[lens + 3] > 200);
  assert.ok(img.data[lens] < 60);
});

test('composite blends with alpha and makes the result opaque', () => {
  const bottom = { width: 2, height: 1, data: Buffer.from([0, 0, 255, 255, 0, 0, 255, 255]) };
  const top = { width: 2, height: 1, data: Buffer.from([255, 0, 0, 0, 255, 0, 0, 255]) };
  const out = composite(bottom, top);
  assert.deepEqual([...out.data], [0, 0, 255, 255, 255, 0, 0, 255]);
  const half = composite(bottom, { width: 2, height: 1, data: Buffer.from([255, 0, 0, 128, 255, 0, 0, 128]) });
  assert.equal(half.data[0], 128);
  assert.equal(half.data[2], 127);
});

test('rejects non-PNG, corrupted and oversized input', () => {
  assert.throws(() => decode(Buffer.from('<?php echo 1; ?>'.repeat(10))), PngError);
  const good = encode({ width: 2, height: 2, data: Buffer.alloc(16, 200) });
  const bad = Buffer.from(good);
  bad[good.length - 20] ^= 0xff; // flip a byte inside a chunk -> CRC mismatch
  assert.throws(() => decode(bad), PngError);
  assert.throws(() => decode(good, { maxWidth: 1 }), PngError);
  // Trailing junk after IEND is ignored, so a PNG+payload polyglot decodes,
  // but the stored file is re-encoded and never contains the payload.
  const polyglot = Buffer.concat([good, Buffer.from('<script>alert(1)</script>')]);
  const reencoded = encode(decode(polyglot));
  assert.equal(reencoded.includes(Buffer.from('<script>')), false);
});

test('decompression bombs are refused', () => {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunk = (type, data) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1');
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(10, 0); ihdr.writeUInt32BE(10, 4); ihdr[8] = 8; ihdr[9] = 6;
  const bomb = zlib.deflateSync(Buffer.alloc(50 * 1024 * 1024));
  const file = Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', bomb), chunk('IEND', Buffer.alloc(0))]);
  assert.throws(() => decode(file), PngError);
});

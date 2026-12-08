import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeGif, halve, lzw } from '../src/core/gif.js';

// Reference GIF LZW decoder, used only to check the encoder.
function lzwDecode(bytes, minCodeSize, pixelCount) {
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  let codeSize = minCodeSize + 1;
  let dict = [];
  const reset = () => { dict = []; for (let i = 0; i < clear; i++) dict[i] = [i]; dict[clear] = []; dict[end] = []; codeSize = minCodeSize + 1; };
  reset();
  const out = [];
  let bit = 0;
  let prev = null;
  const read = () => {
    let code = 0;
    for (let i = 0; i < codeSize; i++, bit++) code |= ((bytes[bit >> 3] >> (bit & 7)) & 1) << i;
    return code;
  };
  while (out.length < pixelCount + 1) {
    const code = read();
    if (code === clear) { reset(); prev = null; continue; }
    if (code === end) break;
    let entry;
    if (code < dict.length) entry = dict[code];
    else entry = [...dict[prev], dict[prev][0]];
    out.push(...entry);
    if (prev !== null && dict.length < 4096) dict.push([...dict[prev], entry[0]]);
    if (dict.length === (1 << codeSize) && codeSize < 12) codeSize++;
    prev = code;
  }
  return out;
}

test('LZW output decodes back to the input (incl. dictionary resets)', () => {
  const input = Buffer.alloc(320 * 240);
  let seed = 7;
  for (let i = 0; i < input.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; input[i] = (seed >> 16) % 252; }
  const decoded = lzwDecode(lzw(input), 8, input.length);
  assert.equal(decoded.length, input.length);
  assert.deepEqual(Buffer.from(decoded), input);
});

test('encodeGif writes a looping GIF89a with one image per frame', () => {
  const frame = (v) => ({ width: 4, height: 2, data: Buffer.alloc(32, v) });
  const gif = encodeGif([frame(0), frame(128), frame(255)]);
  assert.equal(gif.toString('latin1', 0, 6), 'GIF89a');
  assert.equal(gif.readUInt16LE(6), 4);
  assert.ok(gif.includes(Buffer.from('NETSCAPE2.0')));
  assert.equal(gif[gif.length - 1], 0x3b);
  let descriptors = 0;
  for (let i = 0; i < gif.length - 1; i++) if (gif[i] === 0x21 && gif[i + 1] === 0xf9) descriptors++;
  assert.equal(descriptors, 3);
});

test('halve averages 2x2 blocks and weights by alpha', () => {
  const data = Buffer.from([
    255, 0, 0, 255, 0, 0, 255, 0,
    255, 0, 0, 255, 0, 0, 255, 0,
  ]);
  const out = halve({ width: 2, height: 2, data });
  assert.deepEqual([...out.data], [255, 0, 0, 128]);
});

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sendJson } from '../core/http.js';
import { decode, encode, composite, PngError } from '../core/png.js';
import { encodeGif, halve } from '../core/gif.js';
import { OVERLAYS, findOverlay } from '../models/overlays.js';
import { createImage, deleteOwned, imageUrl, listByUser } from '../models/image.js';
import { editorBody } from '../views/editor.js';

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const UPLOAD_DIR = path.join(APP_ROOT, 'uploads');
export const PHOTO_WIDTH = 640;
export const PHOTO_HEIGHT = 480;
export const GIF_WIDTH = 320;
export const GIF_HEIGHT = 240;
const GIF_MIN_FRAMES = 2;
const GIF_MAX_FRAMES = 16;

// Overlays are decoded once and kept in memory.
const overlayCache = new Map();
async function loadOverlay(overlay) {
  if (!overlayCache.has(overlay.id)) {
    overlayCache.set(overlay.id, decode(await fs.readFile(path.join(APP_ROOT, overlay.file))));
  }
  return overlayCache.get(overlay.id);
}

const halfOverlayCache = new Map();
async function loadHalfOverlay(overlay) {
  if (!halfOverlayCache.has(overlay.id)) halfOverlayCache.set(overlay.id, halve(await loadOverlay(overlay)));
  return halfOverlayCache.get(overlay.id);
}

function toJson(image) {
  return { id: Number(image.id), url: imageUrl(image.filename), createdAt: image.created_at };
}

export async function show(req, res) {
  const images = await listByUser(req.user.id);
  await res.page(200, 'Editor', editorBody({ overlays: OVERLAYS, images: images.map(toJson) }));
}

export async function create(req, res) {
  const overlay = findOverlay(req.body.overlay);
  if (!overlay) return sendJson(res, 400, { error: 'Pick an overlay first.' });

  const photo = req.files.find((f) => f.field === 'photo');
  if (!photo || photo.data.length === 0) return sendJson(res, 400, { error: 'No photo was sent.' });

  let base;
  try {
    base = decode(photo.data);
  } catch (err) {
    if (err instanceof PngError) return sendJson(res, 400, { error: 'The photo must be a valid PNG image.' });
    throw err;
  }
  if (base.width !== PHOTO_WIDTH || base.height !== PHOTO_HEIGHT) {
    return sendJson(res, 400, { error: `The photo must be ${PHOTO_WIDTH}x${PHOTO_HEIGHT} pixels.` });
  }

  // The merge happens here, on the server. The stored file is always a fresh
  // encode, so nothing from the uploaded bytes besides pixels survives.
  const merged = composite(base, await loadOverlay(overlay));
  const filename = `${crypto.randomUUID()}.png`;
  await fs.writeFile(path.join(UPLOAD_DIR, filename), encode(merged), { flag: 'wx' });

  const image = await createImage(req.user.id, filename);
  return sendJson(res, 201, { image: toJson(image) });
}

// Animated GIF: the browser sends 320x240 PNG frames; the server merges the
// overlay into every frame and encodes the GIF itself.
export async function createGif(req, res) {
  const overlay = findOverlay(req.body.overlay);
  if (!overlay) return sendJson(res, 400, { error: 'Pick an overlay first.' });

  const files = req.files.filter((f) => f.field === 'frames');
  if (files.length < GIF_MIN_FRAMES || files.length > GIF_MAX_FRAMES) {
    return sendJson(res, 400, { error: `Send between ${GIF_MIN_FRAMES} and ${GIF_MAX_FRAMES} frames.` });
  }

  const top = await loadHalfOverlay(overlay);
  const frames = [];
  for (const file of files) {
    let frame;
    try {
      frame = decode(file.data);
    } catch (err) {
      if (err instanceof PngError) return sendJson(res, 400, { error: 'Every frame must be a valid PNG image.' });
      throw err;
    }
    if (frame.width !== GIF_WIDTH || frame.height !== GIF_HEIGHT) {
      return sendJson(res, 400, { error: `Frames must be ${GIF_WIDTH}x${GIF_HEIGHT} pixels.` });
    }
    frames.push(composite(frame, top));
  }

  const filename = `${crypto.randomUUID()}.gif`;
  await fs.writeFile(path.join(UPLOAD_DIR, filename), encodeGif(frames, { delayCs: 15 }), { flag: 'wx' });
  const image = await createImage(req.user.id, filename);
  return sendJson(res, 201, { image: toJson(image) });
}

export async function remove(req, res) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return sendJson(res, 404, { error: 'Image not found.' });

  const filename = await deleteOwned(id, req.user.id);
  if (!filename) return sendJson(res, 404, { error: 'Image not found.' });
  await fs.rm(path.join(UPLOAD_DIR, path.basename(filename)), { force: true });
  return sendJson(res, 200, { deleted: id });
}

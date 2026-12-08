// Server-side whitelist of overlays. Clients only ever send an id from this
// list, never a path, so they can't make the server read arbitrary files.
// All files are 640x480 PNGs with an alpha channel, in public/overlays/.
export const OVERLAYS = [
  { id: 'frame-polaroid', name: 'Polaroid frame' },
  { id: 'hearts-border', name: 'Hearts border' },
  { id: 'sunglasses', name: 'Sunglasses' },
  { id: 'party-hat', name: 'Party hat' },
  { id: 'mustache', name: 'Mustache' },
  { id: 'cat-ears', name: 'Cat ears' },
  { id: 'speech-bubble', name: 'Speech bubble' },
  { id: 'sparkles', name: 'Sparkles' },
].map((o) => ({ ...o, url: `/assets/overlays/${o.id}.png`, file: `public/overlays/${o.id}.png` }));

export function findOverlay(id) {
  return OVERLAYS.find((o) => o.id === id) || null;
}

import { query } from '../core/db.js';

export async function createImage(userId, filename) {
  const { rows } = await query(
    'INSERT INTO images (user_id, filename) VALUES ($1, $2) RETURNING id, filename, created_at',
    [userId, filename],
  );
  return rows[0];
}

export async function listByUser(userId, limit = 60) {
  const { rows } = await query(
    'SELECT id, filename, created_at FROM images WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2',
    [userId, limit],
  );
  return rows;
}

// Deletes the image only if it belongs to the user. Returns the filename, or null.
export async function deleteOwned(imageId, userId) {
  const { rows } = await query(
    'DELETE FROM images WHERE id = $1 AND user_id = $2 RETURNING filename',
    [imageId, userId],
  );
  return rows[0]?.filename || null;
}

export function imageUrl(filename) {
  return `/uploads/${filename}`;
}

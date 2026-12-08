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

const CARD_COLUMNS = `
  i.id, i.filename, i.created_at, i.user_id, u.username,
  (SELECT count(*) FROM likes l WHERE l.image_id = i.id)::int AS like_count,
  (SELECT count(*) FROM comments c WHERE c.image_id = i.id)::int AS comment_count,
  EXISTS (SELECT 1 FROM likes l WHERE l.image_id = i.id AND l.user_id = $1) AS liked`;

export async function countAll() {
  const { rows } = await query('SELECT count(*)::int AS n FROM images');
  return rows[0].n;
}

export async function listPage({ viewerId, limit, offset }) {
  const { rows } = await query(
    `SELECT ${CARD_COLUMNS} FROM images i JOIN users u ON u.id = i.user_id
     ORDER BY i.created_at DESC, i.id DESC LIMIT $2 OFFSET $3`,
    [viewerId || 0, limit, offset],
  );
  return rows;
}

export async function findWithStats(imageId, viewerId) {
  const { rows } = await query(
    `SELECT ${CARD_COLUMNS}, u.email AS author_email, u.notify_on_comment AS author_notify
     FROM images i JOIN users u ON u.id = i.user_id WHERE i.id = $2`,
    [viewerId || 0, imageId],
  );
  return rows[0] || null;
}

// Toggles the like and returns { liked, likeCount }.
export async function toggleLike(imageId, userId) {
  const removed = await query('DELETE FROM likes WHERE image_id = $1 AND user_id = $2', [imageId, userId]);
  if (removed.rowCount === 0) {
    await query('INSERT INTO likes (image_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [imageId, userId]);
  }
  const { rows } = await query('SELECT count(*)::int AS n FROM likes WHERE image_id = $1', [imageId]);
  return { liked: removed.rowCount === 0, likeCount: rows[0].n };
}

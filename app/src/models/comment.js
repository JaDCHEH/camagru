import { query } from '../core/db.js';

export async function listForImage(imageId) {
  const { rows } = await query(
    `SELECT c.id, c.body, c.created_at, u.username
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.image_id = $1 ORDER BY c.created_at ASC, c.id ASC`,
    [imageId],
  );
  return rows;
}

export async function createComment(imageId, userId, body) {
  const { rows } = await query(
    'INSERT INTO comments (image_id, user_id, body) VALUES ($1, $2, $3) RETURNING id, body, created_at',
    [imageId, userId, body],
  );
  return rows[0];
}

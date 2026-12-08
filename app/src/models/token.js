import crypto from 'node:crypto';
import { query } from '../core/db.js';

// Single-use tokens for email verification, password reset and email change.
// Only the SHA-256 of the token is stored; the raw value lives only in the email link.

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');

export const TTL = {
  verify: 24 * 60 * 60 * 1000,
  reset: 60 * 60 * 1000,
  email_change: 24 * 60 * 60 * 1000,
};

export async function createToken(userId, type, { newEmail = null } = {}) {
  // One live token per user and type: issuing a new one revokes the old ones.
  await query('UPDATE tokens SET used_at = now() WHERE user_id = $1 AND type = $2 AND used_at IS NULL', [userId, type]);
  const raw = crypto.randomBytes(32).toString('base64url');
  await query(
    `INSERT INTO tokens (user_id, type, token_hash, new_email, expires_at)
     VALUES ($1, $2, $3, $4, now() + $5 * interval '1 millisecond')`,
    [userId, type, hash(raw), newEmail, TTL[type]],
  );
  return raw;
}

// Marks the token used and returns its row, or null if it is unknown, used or expired.
export async function consumeToken(raw, type) {
  if (typeof raw !== 'string' || raw.length < 20 || raw.length > 100) return null;
  const { rows } = await query(
    `UPDATE tokens SET used_at = now()
     WHERE token_hash = $1 AND type = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING id, user_id, new_email`,
    [hash(raw), type],
  );
  return rows[0] || null;
}

// Checks a token without using it (to show the reset form before it is submitted).
export async function peekToken(raw, type) {
  if (typeof raw !== 'string' || raw.length < 20 || raw.length > 100) return null;
  const { rows } = await query(
    'SELECT id, user_id FROM tokens WHERE token_hash = $1 AND type = $2 AND used_at IS NULL AND expires_at > now()',
    [hash(raw), type],
  );
  return rows[0] || null;
}

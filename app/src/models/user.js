import { query } from '../core/db.js';

const PUBLIC_COLUMNS = 'id, username, email, is_verified, notify_on_comment, created_at';

export async function findById(id) {
  const { rows } = await query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}

export async function findByUsername(username) {
  const { rows } = await query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE lower(username) = lower($1)`,
    [username],
  );
  return rows[0] || null;
}

export async function findByEmail(email) {
  const { rows } = await query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE lower(email) = lower($1)`, [email]);
  return rows[0] || null;
}

export async function usernameTaken(username, exceptId = 0) {
  const { rows } = await query('SELECT 1 FROM users WHERE lower(username) = lower($1) AND id <> $2', [username, exceptId]);
  return rows.length > 0;
}

// Returns the new user, or null if the username or email was taken in the meantime.
export async function createUser({ username, email, passwordHash }) {
  try {
    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING ${PUBLIC_COLUMNS}`,
      [username, email, passwordHash],
    );
    return rows[0];
  } catch (err) {
    if (err.code === '23505') return null; // unique violation
    throw err;
  }
}

export async function markVerified(id) {
  await query('UPDATE users SET is_verified = true WHERE id = $1', [id]);
}

export async function updatePassword(id, passwordHash) {
  await query('UPDATE users SET password_hash = $2 WHERE id = $1', [id, passwordHash]);
}

export async function findByIdWithHash(id) {
  const { rows } = await query(`SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}

// Returns false if the username was taken in the meantime.
export async function updateAccount(id, { username, notifyOnComment }) {
  try {
    await query('UPDATE users SET username = $2, notify_on_comment = $3 WHERE id = $1', [id, username, notifyOnComment]);
    return true;
  } catch (err) {
    if (err.code === '23505') return false;
    throw err;
  }
}

// Returns false if the email is used by another account.
export async function updateEmail(id, email) {
  try {
    const { rowCount } = await query('UPDATE users SET email = $2 WHERE id = $1', [id, email]);
    return rowCount === 1;
  } catch (err) {
    if (err.code === '23505') return false;
    throw err;
  }
}

import crypto from 'node:crypto';
import { query } from './db.js';

// Server-side sessions stored in PostgreSQL. The cookie holds a random id;
// the database only stores its SHA-256 hash, so a leaked table can't be replayed.

const COOKIE_NAME = 'camagru_sid';
const TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');

function cookieHeader(id, req, maxAgeSeconds) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `${COOKIE_NAME}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

export class Session {
  constructor(req, res, row, id) {
    this.req = req;
    this.res = res;
    this.id = id;
    this.idHash = hash(id);
    this.userId = row.user_id;
    this.csrfToken = row.csrf_token;
    this.flashes = row.flash || [];
  }

  static async load(req, res, cookieId) {
    if (cookieId) {
      const { rows } = await query(
        'SELECT user_id, csrf_token, flash FROM sessions WHERE id_hash = $1 AND expires_at > now()',
        [hash(cookieId)],
      );
      if (rows[0]) return new Session(req, res, rows[0], cookieId);
    }
    return Session.create(req, res, null);
  }

  static async create(req, res, userId, flash = []) {
    const id = randomToken();
    const row = { user_id: userId, csrf_token: randomToken(), flash };
    await query(
      `INSERT INTO sessions (id_hash, user_id, csrf_token, flash, expires_at)
       VALUES ($1, $2, $3, $4, now() + $5 * interval '1 millisecond')`,
      [hash(id), row.user_id, row.csrf_token, JSON.stringify(flash), TTL_MS],
    );
    res.setHeader('Set-Cookie', cookieHeader(id, req, TTL_MS / 1000));
    return new Session(req, res, row, id);
  }

  // New id and CSRF token on every privilege change (login, logout).
  async regenerate(userId) {
    await query('DELETE FROM sessions WHERE id_hash = $1', [this.idHash]);
    const fresh = await Session.create(this.req, this.res, userId, this.flashes);
    Object.assign(this, { id: fresh.id, idHash: fresh.idHash, userId, csrfToken: fresh.csrfToken });
    return this;
  }

  login(userId) { return this.regenerate(userId); }
  logout() { return this.regenerate(null); }

  async flash(type, message) {
    this.flashes.push({ type, message });
    await query('UPDATE sessions SET flash = $2 WHERE id_hash = $1', [this.idHash, JSON.stringify(this.flashes)]);
  }

  async consumeFlashes() {
    const out = this.flashes;
    if (out.length === 0) return out;
    this.flashes = [];
    await query("UPDATE sessions SET flash = '[]' WHERE id_hash = $1", [this.idHash]);
    return out;
  }
}

// Ends every session of a user (after a password reset, for example).
export async function destroyUserSessions(userId) {
  await query('DELETE FROM sessions WHERE user_id = $1', [userId]);
}

export async function purgeExpiredSessions() {
  await query('DELETE FROM sessions WHERE expires_at <= now()');
  await query("DELETE FROM tokens WHERE expires_at <= now() - interval '7 days'");
}

export const SESSION_COOKIE = COOKIE_NAME;

import crypto from 'node:crypto';
import { HttpError, parseCookies, readBody, parseJson, parseMultipart, parseUrlEncoded } from './request.js';
import { Session, SESSION_COOKIE } from './session.js';
import { query } from './db.js';
import { redirect, sendHtml, sendJson } from './http.js';
import { clientIp, hit } from './ratelimit.js';
import { layout } from '../views/layout.js';

const FORM_LIMIT = 64 * 1024;
const UPLOAD_LIMIT = 5 * 1024 * 1024;

export function wantsJson(req) {
  return (req.headers.accept || '').includes('application/json')
    || (req.headers['content-type'] || '').includes('application/json');
}

// Parses the body of non-GET requests into req.body (and req.files for multipart).
export async function bodyParser(req, res, next) {
  req.body = {};
  req.files = [];
  if (req.method === 'GET' || req.method === 'HEAD') return next();

  const header = req.headers['content-type'] || '';
  const type = header.toLowerCase();
  if (type.startsWith('multipart/form-data')) {
    // The boundary is case-sensitive: parse it from the original header.
    const { fields, files } = parseMultipart(await readBody(req, UPLOAD_LIMIT), header, { maxFiles: 16 });
    req.body = fields;
    req.files = files;
  } else if (type.startsWith('application/json')) {
    req.body = parseJson(await readBody(req, FORM_LIMIT));
  } else if (type.startsWith('application/x-www-form-urlencoded')) {
    req.body = parseUrlEncoded(await readBody(req, FORM_LIMIT));
  } else {
    await readBody(req, FORM_LIMIT);
  }
  return next();
}

// Loads (or starts) the session and the logged-in user, and adds res.page().
export async function session(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  req.session = await Session.load(req, res, cookies[SESSION_COOKIE]);
  req.user = null;
  if (req.session.userId) {
    const { rows } = await query(
      'SELECT id, username, email, notify_on_comment FROM users WHERE id = $1',
      [req.session.userId],
    );
    req.user = rows[0] || null;
    if (!req.user) await req.session.logout();
  }

  res.page = async (status, title, body, meta = null) => {
    const flashes = await req.session.consumeFlashes();
    sendHtml(res, status, layout({ title, body, meta, user: req.user, csrfToken: req.session.csrfToken, flashes }));
  };
  return next();
}

function tokensMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// Every state-changing request must carry the session's CSRF token,
// in the `_csrf` form field or the `X-CSRF-Token` header.
export async function csrf(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const token = req.headers['x-csrf-token'] || req.body._csrf;
  if (!tokensMatch(token, req.session.csrfToken)) {
    throw new HttpError(403, 'Your session expired or the form is invalid. Reload the page and try again.');
  }
  return next();
}

export async function requireAuth(req, res, next) {
  if (req.user) return next();
  if (wantsJson(req)) return sendJson(res, 401, { error: 'You need to log in first.' });
  await req.session.flash('info', 'Please log in to use this page.');
  return redirect(res, '/login');
}

export async function guestOnly(req, res, next) {
  if (!req.user) return next();
  return redirect(res, '/');
}

export function rateLimit(name, limit, windowMs) {
  return async (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    if (!hit(`${name}:${clientIp(req)}`, { limit, windowMs })) {
      throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
    }
    return next();
  };
}

import { Router, runChain } from './core/router.js';
import { HttpError } from './core/request.js';
import { sendHtml, sendJson } from './core/http.js';
import { bodyParser, csrf, guestOnly, rateLimit, requireAuth, session, wantsJson } from './core/middleware.js';
import { layout } from './views/layout.js';
import { errorBody } from './views/pages.js';
import { health } from './controllers/home.js';
import * as gallery from './controllers/gallery.js';
import * as auth from './controllers/auth.js';
import * as profile from './controllers/profile.js';
import * as editor from './controllers/editor.js';

const MINUTE = 60 * 1000;

export const router = new Router()
  .get('/', gallery.index)
  .get('/images/:id', gallery.show)
  .get('/api/gallery', gallery.api)
  .post('/images/:id/like', requireAuth, rateLimit('like', 120, MINUTE), gallery.like)
  .post('/images/:id/comments', requireAuth, rateLimit('comment', 20, MINUTE), gallery.comment)
  .get('/signup', guestOnly, auth.showSignup)
  .post('/signup', guestOnly, rateLimit('signup', 10, 15 * MINUTE), auth.signup)
  .get('/verify', auth.verify)
  .get('/login', guestOnly, auth.showLogin)
  .post('/login', guestOnly, rateLimit('login', 10, 15 * MINUTE), auth.login)
  .post('/logout', auth.logout)
  .get('/forgot-password', guestOnly, auth.showForgot)
  .post('/forgot-password', guestOnly, rateLimit('forgot', 5, 15 * MINUTE), auth.forgot)
  .get('/reset-password', auth.showReset)
  .post('/reset-password', rateLimit('reset', 10, 15 * MINUTE), auth.reset)
  .get('/profile', requireAuth, profile.show)
  .post('/profile/account', requireAuth, profile.updateAccountSettings)
  .post('/profile/email', requireAuth, rateLimit('email-change', 10, 15 * MINUTE), profile.requestEmailChange)
  .post('/profile/password', requireAuth, rateLimit('password-change', 10, 15 * MINUTE), profile.changePassword)
  .get('/confirm-email', profile.confirmEmailChange)
  .get('/editor', requireAuth, editor.show)
  .post('/api/images', requireAuth, rateLimit('create-image', 30, MINUTE), editor.create)
  .post('/api/images/gif', requireAuth, rateLimit('create-gif', 10, MINUTE), editor.createGif)
  .post('/api/images/:id/delete', requireAuth, editor.remove);

const STATUS_TEXT = { 401: 'You need to log in.', 422: 'Please fix the form.', 400: 'Bad request.', 403: 'Forbidden.', 404: 'This page does not exist.', 405: 'Method not allowed.', 413: 'That upload is too large.', 429: 'Too many requests.', 500: 'Something went wrong.' };

async function sendError(req, res, status, message = STATUS_TEXT[status] || 'Error.') {
  if (res.headersSent) return res.end();
  if (wantsJson(req)) return sendJson(res, status, { error: message });
  if (res.page) return res.page(status, String(status), errorBody(status, message));
  return sendHtml(res, status, layout({ title: String(status), body: errorBody(status, message) }));
}

export async function handle(req, res) {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');

    // Health checks skip sessions so they don't create session rows.
    if (pathname === '/health') return await health(req, res);

    const { handlers, params, methodNotAllowed } = router.match(req.method, pathname);
    req.params = params || {};
    const final = handlers
      ? handlers
      : [async () => sendError(req, res, methodNotAllowed ? 405 : 404)];
    await runChain([bodyParser, session, csrf, ...final], req, res);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof HttpError ? err.message : undefined;
    try {
      await sendError(req, res, status, message);
    } catch {
      if (!res.headersSent) sendHtml(res, 500, 'Internal error');
      else res.end();
    }
  }
}

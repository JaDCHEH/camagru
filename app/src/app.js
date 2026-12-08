import { Router, runChain } from './core/router.js';
import { HttpError } from './core/request.js';
import { sendHtml, sendJson } from './core/http.js';
import { bodyParser, csrf, session, wantsJson } from './core/middleware.js';
import { layout } from './views/layout.js';
import { errorBody } from './views/pages.js';
import { home, health } from './controllers/home.js';

export const router = new Router()
  .get('/', home);

const STATUS_TEXT = { 400: 'Bad request.', 403: 'Forbidden.', 404: 'This page does not exist.', 405: 'Method not allowed.', 413: 'That upload is too large.', 429: 'Too many requests.', 500: 'Something went wrong.' };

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

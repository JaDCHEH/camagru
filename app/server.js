import http from 'node:http';
import { Router } from './src/core/router.js';
import { sendHtml } from './src/core/http.js';
import { errorPage } from './src/views/pages.js';
import { home, health } from './src/controllers/home.js';
import { pool } from './src/core/db.js';

const PORT = Number(process.env.PORT || 3000);

const router = new Router()
  .get('/', home)
  .get('/health', health);

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const { handler, params, methodNotAllowed } = router.match(req.method, pathname);
    if (!handler) {
      if (methodNotAllowed) return sendHtml(res, 405, errorPage(405, 'Method not allowed.'));
      return sendHtml(res, 404, errorPage(404, 'This page does not exist.'));
    }
    req.params = params;
    await handler(req, res);
  } catch {
    if (!res.headersSent) sendHtml(res, 500, errorPage(500, 'Something went wrong.'));
    else res.end();
  }
});

server.listen(PORT);

function shutdown() {
  server.close(() => pool.end().finally(() => process.exit(0)));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

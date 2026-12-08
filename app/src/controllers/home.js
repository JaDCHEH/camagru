import { query } from '../core/db.js';
import { sendJson } from '../core/http.js';
import { homeBody } from '../views/pages.js';

export async function home(req, res) {
  await res.page(200, 'Home', homeBody());
}

export async function health(req, res) {
  try {
    await query('SELECT 1');
    sendJson(res, 200, { status: 'ok' });
  } catch {
    sendJson(res, 503, { status: 'db_unavailable' });
  }
}

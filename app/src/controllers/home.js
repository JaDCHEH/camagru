import { query } from '../core/db.js';
import { sendHtml, sendJson } from '../core/http.js';
import { homePage } from '../views/pages.js';

export function home(req, res) {
  sendHtml(res, 200, homePage());
}

export async function health(req, res) {
  try {
    await query('SELECT 1');
    sendJson(res, 200, { status: 'ok' });
  } catch {
    sendJson(res, 503, { status: 'db_unavailable' });
  }
}

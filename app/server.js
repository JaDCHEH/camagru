import http from 'node:http';
import { handle } from './src/app.js';
import { pool } from './src/core/db.js';
import { purgeExpiredSessions } from './src/core/session.js';

const PORT = Number(process.env.PORT || 3000);

const server = http.createServer(handle);
server.listen(PORT);

// Clean expired sessions once an hour.
setInterval(() => { purgeExpiredSessions().catch(() => {}); }, 60 * 60 * 1000).unref();

function shutdown() {
  server.close(() => pool.end().finally(() => process.exit(0)));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

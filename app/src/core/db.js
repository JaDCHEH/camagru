import pg from 'pg';

// pg is the Node equivalent of PHP's PDO: a database driver, not a framework.
export const pool = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 10,
});

// Idle client errors must not crash the process or print noise.
pool.on('error', () => {});

// Parameterized queries only: query('SELECT ... WHERE id = $1', [id]).
export function query(text, params = []) {
  return pool.query(text, params);
}

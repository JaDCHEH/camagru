const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; " +
    "style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; " +
    "form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  // Pages carry CSRF tokens and private data: never cache them, so the back
  // button can't show a logged-in page after logout.
  'Cache-Control': 'no-store',
};

export function send(res, status, body, contentType) {
  const payload = Buffer.from(String(body));
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Content-Length': payload.length,
  });
  res.end(res.req.method === 'HEAD' ? undefined : payload);
}

export function sendHtml(res, status, body) {
  send(res, status, body, 'text/html; charset=utf-8');
}

export function sendJson(res, status, data) {
  send(res, status, JSON.stringify(data), 'application/json; charset=utf-8');
}

export function redirect(res, location, status = 303) {
  res.writeHead(status, { ...SECURITY_HEADERS, Location: location, 'Content-Length': 0 });
  res.end();
}

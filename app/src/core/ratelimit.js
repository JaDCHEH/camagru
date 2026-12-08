// Fixed-window in-memory rate limiter, keyed by client IP and route.
// Enough for a single app container.

const buckets = new Map();

// Nginx overwrites X-Real-IP with the real peer address, so clients can't
// spoof it to dodge the limits. Without the proxy, use the socket address.
export function clientIp(req) {
  return String(req.headers['x-real-ip'] || req.socket.remoteAddress || '').trim();
}

export function hit(key, { limit, windowMs }) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
}, 60_000).unref();

// Request helpers: cookies, body reading, urlencoded / JSON / multipart parsing.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    if (!name || name in cookies) continue;
    try {
      cookies[name] = decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      // Malformed cookie value: ignore it.
    }
  }
  return cookies;
}

export function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) {
      reject(new HttpError(413, 'Request body too large.'));
      req.resume();
      return;
    }
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      size += chunk.length;
      if (size > limit) {
        failed = true;
        reject(new HttpError(413, 'Request body too large.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!failed) resolve(Buffer.concat(chunks)); });
    req.on('error', () => { if (!failed) reject(new HttpError(400, 'Bad request.')); });
  });
}

export function parseUrlEncoded(buffer) {
  const out = {};
  for (const [key, value] of new URLSearchParams(buffer.toString('utf8'))) {
    if (!(key in out)) out[key] = value;
  }
  return out;
}

export function parseJson(buffer) {
  if (buffer.length === 0) return {};
  try {
    const data = JSON.parse(buffer.toString('utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    throw new HttpError(400, 'Invalid JSON.');
  }
}

function getBoundary(contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  return match ? (match[1] || match[2]) : null;
}

function parsePartHeaders(text) {
  const headers = {};
  for (const line of text.split('\r\n')) {
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }
  return headers;
}

// Parses multipart/form-data. Returns { fields, files } where each file is
// { field, filename, contentType, data: Buffer }.
export function parseMultipart(buffer, contentType, { maxFiles = 2 } = {}) {
  const boundary = getBoundary(contentType);
  if (!boundary) throw new HttpError(400, 'Missing multipart boundary.');

  const delimiter = Buffer.from(`--${boundary}`);
  const fields = {};
  const files = [];

  let pos = buffer.indexOf(delimiter);
  if (pos === -1) throw new HttpError(400, 'Malformed multipart body.');

  while (true) {
    pos += delimiter.length;
    // "--" right after a delimiter marks the end of the body.
    if (buffer[pos] === 0x2d && buffer[pos + 1] === 0x2d) break;
    if (buffer[pos] !== 0x0d || buffer[pos + 1] !== 0x0a) throw new HttpError(400, 'Malformed multipart body.');
    pos += 2;

    const headerEnd = buffer.indexOf('\r\n\r\n', pos);
    if (headerEnd === -1) throw new HttpError(400, 'Malformed multipart body.');
    const headers = parsePartHeaders(buffer.subarray(pos, headerEnd).toString('utf8'));

    const next = buffer.indexOf(Buffer.concat([Buffer.from('\r\n'), delimiter]), headerEnd + 4);
    if (next === -1) throw new HttpError(400, 'Malformed multipart body.');
    const data = buffer.subarray(headerEnd + 4, next);

    const disposition = headers['content-disposition'] || '';
    const name = /\bname="([^"]*)"/i.exec(disposition)?.[1];
    const filename = /\bfilename="([^"]*)"/i.exec(disposition)?.[1];

    if (name) {
      if (filename !== undefined) {
        if (files.length >= maxFiles) throw new HttpError(400, 'Too many files.');
        files.push({
          field: name,
          filename,
          contentType: headers['content-type'] || 'application/octet-stream',
          data: Buffer.from(data),
        });
      } else if (!(name in fields)) {
        fields[name] = data.toString('utf8');
      }
    }
    pos = next + 2;
  }
  return { fields, files };
}

import { HttpError } from '../core/request.js';
import { redirect } from '../core/http.js';
import { mails } from '../core/mailer.js';
import { countAll, findWithStats, listPage, toggleLike } from '../models/image.js';
import { createComment, listForImage } from '../models/comment.js';
import { galleryBody, imageBody } from '../views/gallery.js';

export const PER_PAGE = 6;
const MAX_COMMENT = 1000;

function imageIdParam(req) {
  const id = Number(req.params.id);
  if (!/^\d{1,15}$/.test(req.params.id) || !Number.isSafeInteger(id) || id <= 0) {
    throw new HttpError(404, 'This picture does not exist.');
  }
  return id;
}

// Only same-site paths are allowed as redirect targets (no open redirects).
function safeBack(value, fallback) {
  return typeof value === 'string' && /^\/(?![/\\])[\w\-/?=&#.%]*$/.test(value) ? value : fallback;
}

export async function index(req, res) {
  const raw = new URL(req.url, 'http://localhost').searchParams.get('page');
  const requested = /^\d{1,6}$/.test(raw || '') ? Number(raw) : 1;
  const total = await countAll();
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(Math.max(requested, 1), totalPages);
  const images = await listPage({ viewerId: req.user?.id, limit: PER_PAGE, offset: (page - 1) * PER_PAGE });
  await res.page(200, page > 1 ? `Gallery, page ${page}` : 'Gallery',
    galleryBody({ images, page, totalPages, user: req.user, csrfToken: req.session.csrfToken }));
}

export async function show(req, res) {
  const id = imageIdParam(req);
  const image = await findWithStats(id, req.user?.id);
  if (!image) throw new HttpError(404, 'This picture does not exist.');
  const comments = await listForImage(id);
  await res.page(200, `Picture by ${image.username}`,
    imageBody({ image, comments, user: req.user, csrfToken: req.session.csrfToken }));
}

export async function like(req, res) {
  const id = imageIdParam(req);
  const image = await findWithStats(id, req.user.id);
  if (!image) throw new HttpError(404, 'This picture does not exist.');
  await toggleLike(id, req.user.id);
  return redirect(res, safeBack(req.body.back, `/images/${id}`));
}

export async function comment(req, res) {
  const id = imageIdParam(req);
  const image = await findWithStats(id, req.user.id);
  if (!image) throw new HttpError(404, 'This picture does not exist.');

  const body = typeof req.body.body === 'string' ? req.body.body.replace(/\r\n/g, '\n').trim() : '';
  let error = null;
  if (!body) error = 'Write something first.';
  else if (body.length > MAX_COMMENT) error = `Comments are limited to ${MAX_COMMENT} characters.`;
  if (error) {
    const comments = await listForImage(id);
    return res.page(200, `Picture by ${image.username}`,
      imageBody({ image, comments, user: req.user, csrfToken: req.session.csrfToken, values: { body }, errors: { body: error } }));
  }

  await createComment(id, req.user.id, body);
  if (image.author_notify && image.user_id !== req.user.id) {
    await mails.newComment({
      author: { username: image.username, email: image.author_email },
      commenter: req.user.username,
      imageId: id,
      body,
    });
  }
  return redirect(res, `/images/${id}#comments`);
}

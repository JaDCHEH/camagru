import { HttpError } from '../core/request.js';
import { redirect, sendJson } from '../core/http.js';
import { wantsJson } from '../core/middleware.js';
import { imageUrl } from '../models/image.js';
import { APP_URL, mails } from '../core/mailer.js';
import { countAll, findWithStats, listPage, toggleLike } from '../models/image.js';
import { createComment, listForImage } from '../models/comment.js';
import { galleryBody, imageBody } from '../views/gallery.js';

export const PER_PAGE = 6;

// Open Graph / Twitter card tags so shared links show the picture.
function previewMeta(image) {
  return {
    'og:type': 'article',
    'og:title': `A picture by ${image.username}`,
    'og:url': `${APP_URL}/images/${image.id}`,
    'og:image': `${APP_URL}/uploads/${image.filename}`,
    'og:site_name': 'Camagru',
    'twitter:card': 'summary_large_image',
  };
}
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
    imageBody({ image, comments, user: req.user, csrfToken: req.session.csrfToken, appUrl: APP_URL }), previewMeta(image));
}

export async function like(req, res) {
  const id = imageIdParam(req);
  const image = await findWithStats(id, req.user.id);
  if (!image) throw new HttpError(404, 'This picture does not exist.');
  const result = await toggleLike(id, req.user.id);
  if (wantsJson(req)) return sendJson(res, 200, result);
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
  if (error && wantsJson(req)) return sendJson(res, 422, { error });
  if (error) {
    const comments = await listForImage(id);
    return res.page(200, `Picture by ${image.username}`,
      imageBody({ image, comments, user: req.user, csrfToken: req.session.csrfToken, appUrl: APP_URL, values: { body }, errors: { body: error } }), previewMeta(image));
  }

  const created = await createComment(id, req.user.id, body);
  if (image.author_notify && image.user_id !== req.user.id) {
    await mails.newComment({
      author: { username: image.username, email: image.author_email },
      commenter: req.user.username,
      imageId: id,
      body,
    });
  }
  if (wantsJson(req)) {
    return sendJson(res, 201, {
      comment: { id: Number(created.id), username: req.user.username, body: created.body, createdAt: created.created_at },
      commentCount: image.comment_count + 1,
    });
  }
  return redirect(res, `/images/${id}#comments`);
}

// JSON page of the gallery, used by infinite scroll.
export async function api(req, res) {
  const raw = new URL(req.url, 'http://localhost').searchParams.get('page');
  const page = /^\d{1,6}$/.test(raw || '') ? Math.max(Number(raw), 1) : 1;
  const total = await countAll();
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const images = page > totalPages ? [] : await listPage({ viewerId: req.user?.id, limit: PER_PAGE, offset: (page - 1) * PER_PAGE });
  return sendJson(res, 200, {
    page,
    totalPages,
    images: images.map((i) => ({
      id: Number(i.id),
      url: imageUrl(i.filename),
      username: i.username,
      createdAt: i.created_at,
      likeCount: i.like_count,
      commentCount: i.comment_count,
      liked: i.liked,
    })),
  });
}

import { html } from '../core/view.js';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

function time(date, withTime = false) {
  const d = new Date(date);
  return html`<time datetime="${d.toISOString()}">${(withTime ? dateTimeFormat : dateFormat).format(d)}${withTime ? ' UTC' : ''}</time>`;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function likeControl({ image, user, csrfToken, back }) {
  const label = plural(image.like_count, 'like');
  if (!user) {
    return html`<span class="stat" title="Log in to like">♡ <span class="like-count">${label}</span></span>`;
  }
  return html`
    <form method="post" action="/images/${image.id}/like" class="inline-form like-form">
      <input type="hidden" name="_csrf" value="${csrfToken}">
      <input type="hidden" name="back" value="${back}">
      <button type="submit" class="like-button${image.liked ? ' liked' : ''}" aria-pressed="${image.liked ? 'true' : 'false'}">
        <span aria-hidden="true">${image.liked ? '♥' : '♡'}</span>
        <span class="like-count">${label}</span>
      </button>
    </form>`;
}

function pagination(page, totalPages) {
  if (totalPages <= 1) return '';
  const link = (n, text, rel) => html`<a href="/?page=${n}" ${rel ? html`rel="${rel}"` : ''}>${text}</a>`;
  return html`
    <nav class="pagination" aria-label="Gallery pages">
      ${page > 1 ? link(page - 1, '← Newer', 'prev') : html`<span class="disabled">← Newer</span>`}
      <span>Page ${page} of ${totalPages}</span>
      ${page < totalPages ? link(page + 1, 'Older →', 'next') : html`<span class="disabled">Older →</span>`}
    </nav>`;
}

export function galleryBody({ images, page, totalPages, user, csrfToken }) {
  const back = page > 1 ? `/?page=${page}` : '/';
  return html`
    <div class="gallery-head">
      <h1>Gallery</h1>
      ${user ? html`<a class="button" href="/editor">Take a picture</a>` : html`<p class="muted"><a href="/login">Log in</a> to like and comment.</p>`}
    </div>
    ${images.length === 0
      ? html`<p class="empty">No pictures yet. ${user ? html`<a href="/editor">Be the first!</a>` : html`<a href="/signup">Sign up</a> and be the first!`}</p>`
      : html`<ul class="gallery" id="gallery" data-auth="${user ? '1' : '0'}" data-page="${page}" data-total-pages="${totalPages}">
          ${images.map((image) => html`
            <li class="card">
              <a href="/images/${image.id}" class="card-image">
                <img src="/uploads/${image.filename}" alt="Picture by ${image.username}" width="640" height="480" loading="lazy">
              </a>
              <div class="card-body">
                <div class="card-meta"><strong>${image.username}</strong> · ${time(image.created_at)}</div>
                <div class="card-actions">
                  ${likeControl({ image, user, csrfToken, back })}
                  <a class="stat" href="/images/${image.id}#comments">💬 ${plural(image.comment_count, 'comment')}</a>
                </div>
              </div>
            </li>`)}
        </ul>`}
    ${pagination(page, totalPages)}
    <p id="gallery-status" class="muted gallery-status" role="status" aria-live="polite"></p>
    <script src="/assets/js/gallery.js" defer></script>`;
}

function shareLinks(image, appUrl) {
  const url = `${appUrl}/images/${image.id}`;
  const text = `A picture by ${image.username} on Camagru`;
  const e = encodeURIComponent;
  return html`
    <div class="share" aria-label="Share this picture">
      <span class="share-label">Share:</span>
      <a class="share-link" href="https://twitter.com/intent/tweet?url=${e(url)}&text=${e(text)}" target="_blank" rel="noopener noreferrer">X</a>
      <a class="share-link" href="https://www.facebook.com/sharer/sharer.php?u=${e(url)}" target="_blank" rel="noopener noreferrer">Facebook</a>
      <a class="share-link" href="https://www.reddit.com/submit?url=${e(url)}&title=${e(text)}" target="_blank" rel="noopener noreferrer">Reddit</a>
      <a class="share-link" href="https://wa.me/?text=${e(`${text} ${url}`)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <button type="button" class="share-link share-copy" data-url="${url}" hidden>Copy link</button>
      <button type="button" class="share-link share-native" data-url="${url}" data-text="${text}" hidden>Share…</button>
    </div>`;
}

export function imageBody({ image, comments, user, csrfToken, appUrl, values = {}, errors = {} }) {
  const back = `/images/${image.id}`;
  return html`
    <article class="image-page">
      <p><a href="/">← Back to the gallery</a></p>
      <img class="image-full" src="/uploads/${image.filename}" alt="Picture by ${image.username}" width="640" height="480">
      <div class="card-meta"><strong>${image.username}</strong> · ${time(image.created_at)}</div>
      <div class="card-actions">${likeControl({ image, user, csrfToken, back })}</div>
      ${shareLinks(image, appUrl)}

      <section id="comments" class="comments">
        <h2 id="comment-count">${plural(image.comment_count, 'comment')}</h2>
        <p id="no-comments" class="muted" ${comments.length ? html`hidden` : ''}>No comments yet.</p>
        ${html`
          <ul class="comment-list" id="comment-list">
            ${comments.map((c) => html`
              <li class="comment">
                <div class="comment-meta"><strong>${c.username}</strong> · ${time(c.created_at, true)}</div>
                <p class="comment-body">${c.body}</p>
              </li>`)}
          </ul>`}
        ${user ? html`
          <form method="post" action="/images/${image.id}/comments" class="comment-form" novalidate>
            <input type="hidden" name="_csrf" value="${csrfToken}">
            <div class="field${errors.body ? ' has-error' : ''}">
              <label for="f-body">Add a comment</label>
              <textarea id="f-body" name="body" rows="3" maxlength="1000" required ${errors.body ? html`aria-invalid="true" aria-describedby="f-body-error"` : ''}>${values.body || ''}</textarea>
              ${errors.body ? html`<small id="f-body-error" class="error">${errors.body}</small>` : ''}
            </div>
            <button type="submit">Post comment</button>
          </form>` : html`<p class="muted"><a href="/login">Log in</a> to comment.</p>`}
      </section>
    </article>
    <script src="/assets/js/gallery.js" defer></script>`;
}

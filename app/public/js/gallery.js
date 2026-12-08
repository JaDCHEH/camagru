// Gallery and picture pages: AJAX likes and comments, infinite scroll, sharing.
// Everything works without JavaScript too; this script only enhances it.
(function () {
  'use strict';

  var csrfToken = document.querySelector('meta[name="csrf-token"]').getAttribute('content');
  var dateFormat = window.Intl ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  var dateTimeFormat = window.Intl ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) : null;

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'text') node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  function timeEl(value, withTime) {
    var d = new Date(value);
    var text = withTime
      ? (dateTimeFormat ? dateTimeFormat.format(d) + ' UTC' : d.toUTCString())
      : (dateFormat ? dateFormat.format(d) : d.toDateString());
    return el('time', { datetime: d.toISOString(), text: text });
  }

  function postJson(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken, Accept: 'application/json' },
      body: body,
      credentials: 'same-origin',
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) throw new Error(data.error || 'Something went wrong.');
        return data;
      });
    });
  }

  // --- Likes (event delegation, so cards added later work too) -------------

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form.classList || !form.classList.contains('like-form')) return;
    event.preventDefault();
    var button = form.querySelector('.like-button');
    if (button.disabled) return;
    button.disabled = true;
    postJson(form.getAttribute('action'), new FormData(form))
      .then(function (data) {
        button.classList.toggle('liked', data.liked);
        button.setAttribute('aria-pressed', data.liked ? 'true' : 'false');
        button.querySelector('[aria-hidden]').textContent = data.liked ? '♥' : '♡';
        button.querySelector('.like-count').textContent = plural(data.likeCount, 'like');
      })
      .catch(function () { form.submit(); })
      .then(function () { button.disabled = false; });
  });

  // --- Comments on the picture page --------------------------------------------

  var commentForm = document.querySelector('.comment-form');
  if (commentForm) {
    var textarea = commentForm.querySelector('textarea');
    var list = document.getElementById('comment-list');
    var count = document.getElementById('comment-count');
    var none = document.getElementById('no-comments');
    var errorEl = el('small', { 'class': 'error', role: 'alert' });
    errorEl.hidden = true;
    textarea.parentNode.appendChild(errorEl);

    commentForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var body = textarea.value.trim();
      if (!body) {
        errorEl.textContent = 'Write something first.';
        errorEl.hidden = false;
        return;
      }
      var button = commentForm.querySelector('button[type="submit"]');
      button.disabled = true;
      postJson(commentForm.getAttribute('action'), new FormData(commentForm))
        .then(function (data) {
          var c = data.comment;
          list.appendChild(el('li', { 'class': 'comment' }, [
            el('div', { 'class': 'comment-meta' }, [el('strong', { text: c.username }), document.createTextNode(' · '), timeEl(c.createdAt, true)]),
            el('p', { 'class': 'comment-body', text: c.body }),
          ]));
          count.textContent = plural(data.commentCount, 'comment');
          none.hidden = true;
          textarea.value = '';
          errorEl.hidden = true;
        })
        .catch(function (err) {
          errorEl.textContent = err.message;
          errorEl.hidden = false;
        })
        .then(function () { button.disabled = false; });
    });
  }

  // --- Sharing on the picture page ---------------------------------------------

  var copyBtn = document.querySelector('.share-copy');
  if (copyBtn) {
    copyBtn.hidden = false;
    copyBtn.addEventListener('click', function () {
      var url = copyBtn.getAttribute('data-url');
      var done = function () {
        copyBtn.textContent = 'Link copied!';
        setTimeout(function () { copyBtn.textContent = 'Copy link'; }, 2000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link:', url); });
      } else {
        window.prompt('Copy this link:', url);
      }
    });
  }
  var nativeBtn = document.querySelector('.share-native');
  if (nativeBtn && navigator.share) {
    nativeBtn.hidden = false;
    nativeBtn.addEventListener('click', function () {
      navigator.share({ title: 'Camagru', text: nativeBtn.getAttribute('data-text'), url: nativeBtn.getAttribute('data-url') })
        .catch(function () { /* user closed the share sheet */ });
    });
  }

  // --- Infinite scroll on the gallery --------------------------------------------

  var gallery = document.getElementById('gallery');
  if (!gallery) return;

  var page = Number(gallery.getAttribute('data-page'));
  var totalPages = Number(gallery.getAttribute('data-total-pages'));
  var loggedIn = gallery.getAttribute('data-auth') === '1';
  var statusEl = document.getElementById('gallery-status');
  var pagination = document.querySelector('.pagination');
  var loading = false;
  if (page >= totalPages) return;
  if (pagination) pagination.hidden = true;

  function card(image) {
    var like;
    if (loggedIn) {
      like = el('form', { method: 'post', action: '/images/' + image.id + '/like', 'class': 'inline-form like-form' }, [
        el('input', { type: 'hidden', name: '_csrf', value: csrfToken }),
        el('input', { type: 'hidden', name: 'back', value: '/' }),
        el('button', { type: 'submit', 'class': 'like-button' + (image.liked ? ' liked' : ''), 'aria-pressed': image.liked ? 'true' : 'false' }, [
          el('span', { 'aria-hidden': 'true', text: image.liked ? '♥' : '♡' }),
          document.createTextNode(' '),
          el('span', { 'class': 'like-count', text: plural(image.likeCount, 'like') }),
        ]),
      ]);
    } else {
      like = el('span', { 'class': 'stat', title: 'Log in to like' }, [
        document.createTextNode('♡ '),
        el('span', { 'class': 'like-count', text: plural(image.likeCount, 'like') }),
      ]);
    }
    return el('li', { 'class': 'card' }, [
      el('a', { href: '/images/' + image.id, 'class': 'card-image' }, [
        el('img', { src: image.url, alt: 'Picture by ' + image.username, width: '640', height: '480', loading: 'lazy' }),
      ]),
      el('div', { 'class': 'card-body' }, [
        el('div', { 'class': 'card-meta' }, [el('strong', { text: image.username }), document.createTextNode(' · '), timeEl(image.createdAt, false)]),
        el('div', { 'class': 'card-actions' }, [
          like,
          el('a', { 'class': 'stat', href: '/images/' + image.id + '#comments', text: '💬 ' + plural(image.commentCount, 'comment') }),
        ]),
      ]),
    ]);
  }

  function loadMore() {
    if (loading || page >= totalPages) return;
    loading = true;
    statusEl.textContent = 'Loading more pictures…';
    fetch('/api/gallery?page=' + (page + 1), { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        data.images.forEach(function (image) { gallery.appendChild(card(image)); });
        page = data.page;
        totalPages = data.totalPages;
        statusEl.textContent = page >= totalPages ? 'You have seen every picture.' : '';
        loading = false;
        if (page < totalPages) checkScroll();
      })
      .catch(function () {
        statusEl.textContent = '';
        loading = false;
        if (pagination) pagination.hidden = false;
      });
  }

  function checkScroll() {
    var rect = gallery.getBoundingClientRect();
    if (rect.bottom - window.innerHeight < 600) loadMore();
  }

  window.addEventListener('scroll', checkScroll);
  window.addEventListener('resize', checkScroll);
  checkScroll();
})();

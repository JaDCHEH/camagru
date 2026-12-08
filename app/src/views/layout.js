import { html } from '../core/view.js';

function nav(user, csrfToken) {
  if (!user) {
    return html`
      <a href="/">Gallery</a>
      <a href="/login">Log in</a>
      <a class="button" href="/signup">Sign up</a>`;
  }
  return html`
    <a href="/">Gallery</a>
    <a href="/editor">Editor</a>
    <a href="/profile">${user.username}</a>
    <form class="inline-form" method="post" action="/logout">
      <input type="hidden" name="_csrf" value="${csrfToken}">
      <button type="submit" class="link-button">Log out</button>
    </form>`;
}

export function layout({ title, body, meta = null, user = null, csrfToken = '', flashes = [] }) {
  return html`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="${csrfToken}">
  <title>${title} · Camagru</title>
  ${meta ? Object.entries(meta).map(([k, v]) => html`<meta ${k.startsWith('og:') ? html`property` : html`name`}="${k}" content="${v}">
  `) : ''}  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/css/main.css">
</head>
<body>
  <header class="site-header">
    <a class="brand" href="/">Camagru</a>
    <nav class="site-nav">${nav(user, csrfToken)}</nav>
  </header>
  <main class="site-main">
    ${flashes.map((f) => html`<p class="flash flash-${f.type}" role="status">${f.message}</p>`)}
    ${body}
  </main>
  <footer class="site-footer">
    <p>Camagru · a 42 project</p>
  </footer>
</body>
</html>`;
}

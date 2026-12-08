import { html } from '../core/view.js';

export function layout({ title, body }) {
  return html`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · Camagru</title>
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/css/main.css">
</head>
<body>
  <header class="site-header">
    <a class="brand" href="/">Camagru</a>
    <nav class="site-nav">
      <a href="/">Gallery</a>
    </nav>
  </header>
  <main class="site-main">
    ${body}
  </main>
  <footer class="site-footer">
    <p>Camagru · a 42 project</p>
  </footer>
</body>
</html>`;
}

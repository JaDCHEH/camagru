import { html } from '../core/view.js';

export function homeBody({ overlays }) {
  return html`
    <section class="hero">
      <h1>Hello from Camagru</h1>
      <p>Work in progress: the core is in place. Accounts, the editor and the gallery come next.</p>
    </section>
    <section>
      <h2>Overlays</h2>
      <p class="muted">These will be picked in the editor and merged onto your photo on the server.</p>
      <ul class="overlay-grid">
        ${overlays.map((o) => html`
          <li class="overlay-card">
            <img src="${o.url}" alt="${o.name}" width="640" height="480" loading="lazy">
            <span>${o.name}</span>
          </li>`)}
      </ul>
    </section>`;
}

export function errorBody(status, message) {
  return html`
    <section class="hero">
      <h1>${status}</h1>
      <p>${message}</p>
      <p><a href="/">Back to the gallery</a></p>
    </section>`;
}

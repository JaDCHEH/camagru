import { html } from '../core/view.js';

export function homeBody() {
  return html`
    <section class="hero">
      <h1>Hello from Camagru</h1>
      <p>The core is in place. Accounts, the editor and the gallery come next.</p>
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

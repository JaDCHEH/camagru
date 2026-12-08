import { html } from '../core/view.js';

export function errorBody(status, message) {
  return html`
    <section class="hero">
      <h1>${status}</h1>
      <p>${message}</p>
      <p><a href="/">Back to the gallery</a></p>
    </section>`;
}

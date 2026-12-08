import { html } from '../core/view.js';
import { layout } from './layout.js';

export function homePage() {
  return layout({
    title: 'Home',
    body: html`
      <section class="hero">
        <h1>Hello from Camagru</h1>
        <p>The containers are up. Accounts, the editor and the gallery come next.</p>
      </section>`,
  });
}

export function errorPage(status, message) {
  return layout({
    title: String(status),
    body: html`
      <section class="hero">
        <h1>${status}</h1>
        <p>${message}</p>
        <p><a href="/">Back to the gallery</a></p>
      </section>`,
  });
}

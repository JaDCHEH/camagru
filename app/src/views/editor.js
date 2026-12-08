import { html } from '../core/view.js';

function thumb(image) {
  return html`
    <li class="thumb" data-id="${image.id}">
      <img src="${image.url}" alt="Your picture" width="640" height="480" loading="lazy">
      ${image.url.endsWith('.gif') ? html`<span class="badge">GIF</span>` : ''}
      <button type="button" class="thumb-delete" data-id="${image.id}">Delete</button>
    </li>`;
}

export function editorBody({ overlays, images }) {
  return html`
    <h1 class="visually-hidden">Editor</h1>
    <div class="editor">
      <section class="editor-main" aria-label="Take a picture">
        <div class="stage" id="stage">
          <video id="video" class="stage-media mirrored" autoplay playsinline muted></video>
          <img id="uploaded" class="stage-media" alt="Your uploaded picture" hidden>
          <img id="overlay-preview" class="stage-overlay" alt="" hidden>
          <p id="stage-message" class="stage-message">Starting your webcam…</p>
        </div>

        <div class="controls">
          <button type="button" id="capture" disabled>Take picture</button>
          <button type="button" id="record-gif" class="button-secondary" disabled>Record GIF</button>
          <label class="button button-secondary" for="upload">Upload an image instead</label>
          <input type="file" id="upload" accept="image/png,image/jpeg,image/webp,image/gif" class="visually-hidden">
          <button type="button" id="use-webcam" class="button-secondary" hidden>Back to webcam</button>
        </div>
        <p id="status" class="status" role="status" aria-live="polite"></p>

        <fieldset class="overlay-picker">
          <legend>Pick an overlay</legend>
          <ul>
            ${overlays.map((o) => html`
              <li>
                <input type="radio" name="overlay" id="ov-${o.id}" value="${o.id}" data-url="${o.url}">
                <label for="ov-${o.id}">
                  <img src="${o.url}" alt="" width="640" height="480">
                  <span>${o.name}</span>
                </label>
              </li>`)}
          </ul>
        </fieldset>
      </section>

      <aside class="editor-side" aria-label="Your pictures">
        <h2>Your pictures</h2>
        <p id="no-thumbs" class="muted" ${images.length ? html`hidden` : ''}>Nothing yet. Take your first picture!</p>
        <ul id="thumbs" class="thumbs">${images.map(thumb)}</ul>
      </aside>
    </div>
    <canvas id="canvas" width="640" height="480" hidden></canvas>
    <canvas id="gif-canvas" width="320" height="240" hidden></canvas>
    <script src="/assets/js/editor.js" defer></script>`;
}

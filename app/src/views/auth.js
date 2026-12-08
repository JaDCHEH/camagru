import { html } from '../core/view.js';

function field({ label, name, type = 'text', value = '', error, attrs = '', hint }) {
  const id = `f-${name}`;
  return html`
    <div class="field${error ? ' has-error' : ''}">
      <label for="${id}">${label}</label>
      ${renderInput(id, name, type, value, attrs, Boolean(error), hint)}
      ${hint ? html`<small id="${id}-hint" class="hint">${hint}</small>` : ''}
      ${error ? html`<small id="${id}-error" class="error">${error}</small>` : ''}
    </div>`;
}

// Attribute sets are fixed strings from this file, never user input.
const INPUT_ATTRS = {
  username: { required: true, minlength: 3, maxlength: 20, pattern: '[A-Za-z0-9_]{3,20}', autocomplete: 'username' },
  email: { required: true, maxlength: 254, autocomplete: 'email' },
  newPassword: { required: true, minlength: 8, maxlength: 128, autocomplete: 'new-password' },
  loginUsername: { required: true, maxlength: 20, autocomplete: 'username' },
  currentPassword: { required: true, maxlength: 128, autocomplete: 'current-password' },
};

function renderInput(id, name, type, value, attrsKey, invalid, hint) {
  const a = INPUT_ATTRS[attrsKey] || {};
  const describedBy = [hint ? `${id}-hint` : '', invalid ? `${id}-error` : ''].filter(Boolean).join(' ');
  return html`<input id="${id}" name="${name}" type="${type}" value="${type === 'password' ? '' : value}"
    ${a.required ? html`required` : ''}
    ${a.minlength ? html`minlength="${a.minlength}"` : ''}
    ${a.maxlength ? html`maxlength="${a.maxlength}"` : ''}
    ${a.pattern ? html`pattern="${a.pattern}"` : ''}
    ${a.autocomplete ? html`autocomplete="${a.autocomplete}"` : ''}
    ${describedBy ? html`aria-describedby="${describedBy}"` : ''}
    ${invalid ? html`aria-invalid="true"` : ''}>`;
}

export { field };

export function signupBody({ csrfToken, values = {}, errors = {} }) {
  return html`
    <section class="auth-card">
      <h1>Create your account</h1>
      <form method="post" action="/signup" novalidate>
        <input type="hidden" name="_csrf" value="${csrfToken}">
        ${field({ label: 'Username', name: 'username', value: values.username, error: errors.username, attrs: 'username', hint: '3 to 20 letters, digits or underscores.' })}
        ${field({ label: 'Email', name: 'email', type: 'email', value: values.email, error: errors.email, attrs: 'email' })}
        ${field({ label: 'Password', name: 'password', type: 'password', error: errors.password, attrs: 'newPassword', hint: 'At least 8 characters, with an uppercase letter, a lowercase letter and a digit.' })}
        <button type="submit">Sign up</button>
      </form>
      <p class="muted">Already have an account? <a href="/login">Log in</a></p>
    </section>`;
}

export function checkEmailBody({ email }) {
  return html`
    <section class="auth-card">
      <h1>Check your inbox</h1>
      <p>We sent a confirmation link to <strong>${email}</strong>. Open it to activate your account. The link is valid for 24 hours.</p>
      <p class="muted">No email? Check your spam folder, or <a href="/signup">try again</a>.</p>
    </section>`;
}

export function loginBody({ csrfToken, values = {}, error }) {
  return html`
    <section class="auth-card">
      <h1>Log in</h1>
      ${error ? html`<p class="flash flash-error" role="alert">${error}</p>` : ''}
      <form method="post" action="/login" novalidate>
        <input type="hidden" name="_csrf" value="${csrfToken}">
        ${field({ label: 'Username', name: 'username', value: values.username, attrs: 'loginUsername' })}
        ${field({ label: 'Password', name: 'password', type: 'password', attrs: 'currentPassword' })}
        <button type="submit">Log in</button>
      </form>
      <p class="muted"><a href="/forgot-password">Forgot your password?</a></p>
      <p class="muted">New here? <a href="/signup">Create an account</a></p>
    </section>`;
}

export function forgotBody({ csrfToken, values = {}, errors = {}, sent = false }) {
  if (sent) {
    return html`
      <section class="auth-card">
        <h1>Check your inbox</h1>
        <p>If an account uses <strong>${values.email}</strong>, we sent it a link to reset the password. The link is valid for 1 hour.</p>
        <p class="muted"><a href="/login">Back to log in</a></p>
      </section>`;
  }
  return html`
    <section class="auth-card">
      <h1>Forgot your password?</h1>
      <p class="muted">Enter your account's email and we'll send you a link to choose a new password.</p>
      <form method="post" action="/forgot-password" novalidate>
        <input type="hidden" name="_csrf" value="${csrfToken}">
        ${field({ label: 'Email', name: 'email', type: 'email', value: values.email, error: errors.email, attrs: 'email' })}
        <button type="submit">Send reset link</button>
      </form>
      <p class="muted"><a href="/login">Back to log in</a></p>
    </section>`;
}

export function resetBody({ csrfToken, token, errors = {} }) {
  return html`
    <section class="auth-card">
      <h1>Choose a new password</h1>
      <form method="post" action="/reset-password" novalidate>
        <input type="hidden" name="_csrf" value="${csrfToken}">
        <input type="hidden" name="token" value="${token}">
        ${field({ label: 'New password', name: 'password', type: 'password', error: errors.password, attrs: 'newPassword', hint: 'At least 8 characters, with an uppercase letter, a lowercase letter and a digit.' })}
        ${field({ label: 'Confirm new password', name: 'confirm', type: 'password', error: errors.confirm, attrs: 'newPassword' })}
        <button type="submit">Save new password</button>
      </form>
    </section>`;
}

export function invalidLinkBody() {
  return html`
    <section class="auth-card">
      <h1>This link doesn't work</h1>
      <p>The reset link is invalid, already used or expired.</p>
      <p><a href="/forgot-password">Ask for a new link</a></p>
    </section>`;
}

import { html } from '../core/view.js';
import { field } from './auth.js';

const PASSWORD_HINT = 'At least 8 characters, with an uppercase letter, a lowercase letter and a digit.';

function csrfInput(token) {
  return html`<input type="hidden" name="_csrf" value="${token}">`;
}

export function profileBody({ user, csrfToken, values = {}, errors = {}, pendingEmail = null }) {
  const account = values.account || { username: user.username, notify: user.notify_on_comment };
  const e = errors;
  return html`
    <h1>Your profile</h1>
    <div class="profile-grid">
      <section class="panel">
        <h2>Account</h2>
        <form method="post" action="/profile/account" novalidate>
          ${csrfInput(csrfToken)}
          ${field({ label: 'Username', name: 'username', value: account.username, error: e.username, attrs: 'username', hint: '3 to 20 letters, digits or underscores.' })}
          <div class="field checkbox">
            <label><input type="checkbox" name="notify_on_comment" value="1" ${account.notify ? html`checked` : ''}>
              Email me when someone comments on my pictures</label>
          </div>
          <button type="submit">Save</button>
        </form>
      </section>

      <section class="panel">
        <h2>Email</h2>
        <p class="muted">Current: <strong>${user.email}</strong></p>
        ${pendingEmail ? html`<p class="flash flash-info">We sent a confirmation link to <strong>${pendingEmail}</strong>. Your email changes once you open it.</p>` : ''}
        <form method="post" action="/profile/email" novalidate>
          ${csrfInput(csrfToken)}
          <input type="text" class="visually-hidden" autocomplete="username" value="${user.username}" tabindex="-1" aria-hidden="true" readonly>
          ${field({ label: 'New email', name: 'email', type: 'email', value: values.email, error: e.email, attrs: 'email' })}
          ${field({ label: 'Current password', name: 'current_password', type: 'password', error: e.emailPassword, attrs: 'currentPassword' })}
          <button type="submit">Change email</button>
        </form>
      </section>

      <section class="panel">
        <h2>Password</h2>
        <form method="post" action="/profile/password" novalidate>
          ${csrfInput(csrfToken)}
          <input type="text" class="visually-hidden" autocomplete="username" value="${user.username}" tabindex="-1" aria-hidden="true" readonly>
          ${field({ label: 'Current password', name: 'current_password', type: 'password', error: e.currentPassword, attrs: 'currentPassword' })}
          ${field({ label: 'New password', name: 'password', type: 'password', error: e.password, attrs: 'newPassword', hint: PASSWORD_HINT })}
          ${field({ label: 'Confirm new password', name: 'confirm', type: 'password', error: e.confirm, attrs: 'newPassword' })}
          <button type="submit">Change password</button>
        </form>
      </section>
    </div>`;
}

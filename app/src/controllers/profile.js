import { rules, validate } from '../core/validator.js';
import { hashPassword, verifyPassword } from '../core/password.js';
import { redirect } from '../core/http.js';
import { mails } from '../core/mailer.js';
import { query } from '../core/db.js';
import {
  findByEmail, findById, findByIdWithHash, updateAccount, updateEmail, updatePassword, usernameTaken,
} from '../models/user.js';
import { consumeToken, createToken } from '../models/token.js';
import { profileBody } from '../views/profile.js';

const str = (v) => (typeof v === 'string' ? v : '');

function render(req, res, status, extra = {}) {
  return res.page(status, 'Profile', profileBody({ user: req.user, csrfToken: req.session.csrfToken, ...extra }));
}

export async function show(req, res) {
  await render(req, res, 200);
}

export async function updateAccountSettings(req, res) {
  const { errors, values } = validate({ username: [rules.username] }, req.body);
  const notify = req.body.notify_on_comment === '1';
  const account = { username: values.username, notify };

  if (!errors.username && await usernameTaken(values.username, req.user.id)) {
    errors.username = 'This username is already taken.';
  }
  if (!errors.username && !await updateAccount(req.user.id, { username: values.username, notifyOnComment: notify })) {
    errors.username = 'This username is already taken.';
  }
  if (errors.username) return render(req, res, 200, { values: { account }, errors });

  await req.session.flash('success', 'Your account settings are saved.');
  return redirect(res, '/profile');
}

export async function requestEmailChange(req, res) {
  const { errors, values } = validate({ email: [rules.email] }, req.body);
  const user = await findByIdWithHash(req.user.id);
  if (!await verifyPassword(str(req.body.current_password).slice(0, 128), user.password_hash)) {
    errors.emailPassword = 'Your current password is not correct.';
  }
  if (!errors.email && values.email.toLowerCase() === user.email.toLowerCase()) {
    errors.email = 'This is already your email.';
  }
  if (Object.keys(errors).length > 0) return render(req, res, 200, { values: { email: values.email }, errors });

  // If another account already uses the address, say nothing about it: the
  // page looks the same and no mail is sent. The confirm step re-checks too.
  if (!await findByEmail(values.email)) {
    const token = await createToken(user.id, 'email_change', { newEmail: values.email });
    await mails.confirmEmailChange(user, values.email, token);
    await mails.emailChangeRequested(user, values.email);
  }
  return render(req, res, 200, { pendingEmail: values.email });
}

export async function confirmEmailChange(req, res) {
  const raw = new URL(req.url, 'http://localhost').searchParams.get('token');
  const token = await consumeToken(raw, 'email_change');
  if (!token || !token.new_email) {
    await req.session.flash('error', 'This confirmation link is invalid, already used or expired.');
    return redirect(res, req.user ? '/profile' : '/');
  }
  if (!await updateEmail(token.user_id, token.new_email)) {
    await req.session.flash('error', 'That email is now used by another account.');
    return redirect(res, req.user ? '/profile' : '/');
  }
  // The new address is confirmed by this link.
  await query('UPDATE users SET is_verified = true WHERE id = $1', [token.user_id]);
  const user = await findById(token.user_id);
  await req.session.flash('success', `Your email is now ${user.email}.`);
  return redirect(res, req.user ? '/profile' : '/login');
}

export async function changePassword(req, res) {
  const errors = {};
  const user = await findByIdWithHash(req.user.id);
  if (!await verifyPassword(str(req.body.current_password).slice(0, 128), user.password_hash)) {
    errors.currentPassword = 'Your current password is not correct.';
  }
  const passwordError = rules.password(req.body.password);
  if (passwordError) errors.password = passwordError;
  else if (req.body.confirm !== req.body.password) errors.confirm = 'The two passwords do not match.';
  if (Object.keys(errors).length > 0) return render(req, res, 200, { errors });

  await updatePassword(user.id, await hashPassword(req.body.password));
  // Log out every other device, and give this one a fresh session.
  await query('DELETE FROM sessions WHERE user_id = $1 AND id_hash <> $2', [user.id, req.session.idHash]);
  await req.session.login(user.id);
  await req.session.flash('success', 'Your password was changed. Other devices were logged out.');
  return redirect(res, '/profile');
}

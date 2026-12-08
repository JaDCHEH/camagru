import { rules, validate } from '../core/validator.js';
import { burnTime, hashPassword, verifyPassword } from '../core/password.js';
import { destroyUserSessions } from '../core/session.js';
import { redirect } from '../core/http.js';
import { mails } from '../core/mailer.js';
import { createUser, findByEmail, findById, findByUsername, markVerified, updatePassword, usernameTaken } from '../models/user.js';
import { consumeToken, createToken, peekToken } from '../models/token.js';
import { checkEmailBody, forgotBody, invalidLinkBody, loginBody, resetBody, signupBody } from '../views/auth.js';

const signupSchema = {
  username: [rules.username],
  email: [rules.email],
  password: [rules.password],
};

export async function showSignup(req, res) {
  await res.page(200, 'Sign up', signupBody({ csrfToken: req.session.csrfToken }));
}

export async function signup(req, res) {
  const { valid, errors, values } = validate(signupSchema, req.body);

  if (valid && await usernameTaken(values.username)) {
    errors.username = 'This username is already taken.';
  }
  if (Object.keys(errors).length > 0 || !valid) {
    return res.page(200, 'Sign up', signupBody({ csrfToken: req.session.csrfToken, values, errors }));
  }

  // If the email is already registered, behave exactly like a successful
  // sign-up and warn the owner by email, so the form can't be used to find
  // out which addresses have an account.
  const existing = await findByEmail(values.email);
  if (existing) {
    await hashPassword(values.password); // same work as a real sign-up, so timing doesn't leak
    await mails.alreadyRegistered(existing);
  } else {
    const user = await createUser({
      username: values.username,
      email: values.email,
      passwordHash: await hashPassword(values.password),
    });
    if (!user) {
      errors.username = 'This username is already taken.';
      return res.page(200, 'Sign up', signupBody({ csrfToken: req.session.csrfToken, values, errors }));
    }
    const token = await createToken(user.id, 'verify');
    await mails.verify(user, token);
  }
  return res.page(200, 'Check your inbox', checkEmailBody({ email: values.email }));
}

export async function verify(req, res) {
  const raw = new URL(req.url, 'http://localhost').searchParams.get('token');
  const token = await consumeToken(raw, 'verify');
  if (!token) {
    await req.session.flash('error', 'This confirmation link is invalid, already used or expired.');
    return redirect(res, '/');
  }
  await markVerified(token.user_id);
  const user = await findById(token.user_id);
  await req.session.flash('success', `Your account is confirmed${user ? `, ${user.username}` : ''}. You can now log in.`);
  return redirect(res, '/login');
}

// ---- Login / logout ----

const LOGIN_ERROR = 'Wrong username or password.';

export async function showLogin(req, res) {
  await res.page(200, 'Log in', loginBody({ csrfToken: req.session.csrfToken }));
}

export async function login(req, res) {
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const values = { username };
  const fail = (error) => res.page(200, 'Log in', loginBody({ csrfToken: req.session.csrfToken, values, error }));

  if (!username || !password || username.length > 20 || password.length > 128) return fail(LOGIN_ERROR);

  const user = await findByUsername(username);
  const ok = user ? await verifyPassword(password, user.password_hash) : await burnTime(password);
  if (!ok) return fail(LOGIN_ERROR);

  if (!user.is_verified) {
    const token = await createToken(user.id, 'verify');
    await mails.verify(user, token);
    return fail('Your account is not confirmed yet. We just sent a new confirmation link to your email.');
  }

  await req.session.login(user.id);
  await req.session.flash('success', `Welcome back, ${user.username}!`);
  return redirect(res, '/');
}

export async function logout(req, res) {
  await req.session.logout();
  await req.session.flash('info', 'You are logged out.');
  return redirect(res, '/');
}

// ---- Forgot / reset password ----

export async function showForgot(req, res) {
  await res.page(200, 'Forgot password', forgotBody({ csrfToken: req.session.csrfToken }));
}

export async function forgot(req, res) {
  const { valid, errors, values } = validate({ email: [rules.email] }, req.body);
  if (!valid) {
    return res.page(200, 'Forgot password', forgotBody({ csrfToken: req.session.csrfToken, values, errors }));
  }
  // Same answer whether or not the email has an account.
  const user = await findByEmail(values.email);
  if (user) {
    const token = await createToken(user.id, 'reset');
    await mails.reset(user, token);
  }
  return res.page(200, 'Check your inbox', forgotBody({ csrfToken: req.session.csrfToken, values, sent: true }));
}

export async function showReset(req, res) {
  const raw = new URL(req.url, 'http://localhost').searchParams.get('token');
  if (!await peekToken(raw, 'reset')) return res.page(200, 'Invalid link', invalidLinkBody());
  await res.page(200, 'Reset password', resetBody({ csrfToken: req.session.csrfToken, token: raw }));
}

export async function reset(req, res) {
  const raw = req.body.token;
  const { valid, errors, values } = validate({ password: [rules.password] }, req.body);
  if (valid && req.body.confirm !== values.password) errors.confirm = 'The two passwords do not match.';
  if (Object.keys(errors).length > 0) {
    if (!await peekToken(raw, 'reset')) return res.page(200, 'Invalid link', invalidLinkBody());
    return res.page(200, 'Reset password', resetBody({ csrfToken: req.session.csrfToken, token: raw, errors }));
  }

  const token = await consumeToken(raw, 'reset');
  if (!token) return res.page(200, 'Invalid link', invalidLinkBody());

  await updatePassword(token.user_id, await hashPassword(values.password));
  // The link proves the user owns the email, so it also confirms the account.
  await markVerified(token.user_id);
  // Log out every device that used the old password.
  await destroyUserSessions(token.user_id);
  await req.session.logout();
  await req.session.flash('success', 'Your password was changed. You can log in with the new one.');
  return redirect(res, '/login');
}

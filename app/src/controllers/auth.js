import { rules, validate } from '../core/validator.js';
import { hashPassword } from '../core/password.js';
import { redirect } from '../core/http.js';
import { mails } from '../core/mailer.js';
import { createUser, findByEmail, findById, markVerified, usernameTaken } from '../models/user.js';
import { consumeToken, createToken } from '../models/token.js';
import { checkEmailBody, signupBody } from '../views/auth.js';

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
    return res.page(422, 'Sign up', signupBody({ csrfToken: req.session.csrfToken, values, errors }));
  }

  // If the email is already registered, behave exactly like a successful
  // sign-up and warn the owner by email, so the form can't be used to find
  // out which addresses have an account.
  const existing = await findByEmail(values.email);
  if (existing) {
    await mails.alreadyRegistered(existing);
  } else {
    const user = await createUser({
      username: values.username,
      email: values.email,
      passwordHash: await hashPassword(values.password),
    });
    if (!user) {
      errors.username = 'This username is already taken.';
      return res.page(422, 'Sign up', signupBody({ csrfToken: req.session.csrfToken, values, errors }));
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
  return redirect(res, '/');
}

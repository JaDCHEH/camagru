import nodemailer from 'nodemailer';
import { html } from './view.js';

// nodemailer is the Node equivalent of PHP's mail(): it only sends messages over SMTP.

const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 1025),
  secure: process.env.SMTP_SECURE === 'true',
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
  logger: false,
  debug: false,
});

const FROM = process.env.MAIL_FROM || 'Camagru <no-reply@camagru.local>';
export const APP_URL = (process.env.APP_URL || 'http://localhost:8080').replace(/\/$/, '');

function wrap(title, bodyHtml) {
  return String(html`<!DOCTYPE html>
<html><body style="font-family: system-ui, sans-serif; color: #1d1d1f; max-width: 520px; margin: 0 auto; padding: 24px;">
  <h2 style="margin-top: 0;">${title}</h2>
  ${bodyHtml}
  <p style="color: #6e6e73; font-size: 13px; margin-top: 32px;">Camagru · a 42 project</p>
</body></html>`);
}

function button(url, label) {
  return html`<p><a href="${url}" style="display: inline-block; padding: 10px 18px; background: #1d1d1f; color: #fff; border-radius: 8px; text-decoration: none;">${label}</a></p>
  <p style="font-size: 13px; color: #6e6e73;">Or paste this link into your browser:<br>${url}</p>`;
}

// Returns true when the server accepted the message.
export async function sendMail({ to, subject, text, htmlBody }) {
  try {
    await transport.sendMail({ from: FROM, to, subject, text, html: wrap(subject, htmlBody) });
    return true;
  } catch {
    return false;
  }
}

export const mails = {
  verify(user, token) {
    const url = `${APP_URL}/verify?token=${encodeURIComponent(token)}`;
    return sendMail({
      to: user.email,
      subject: 'Confirm your Camagru account',
      text: `Hi ${user.username},\n\nConfirm your account by opening this link (valid for 24 hours):\n${url}\n\nIf you didn't sign up, ignore this email.`,
      htmlBody: html`<p>Hi ${user.username},</p><p>Confirm your account to start taking pictures. The link is valid for 24 hours.</p>${button(url, 'Confirm my account')}<p>If you didn't sign up, ignore this email.</p>`,
    });
  },

  reset(user, token) {
    const url = `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
    return sendMail({
      to: user.email,
      subject: 'Reset your Camagru password',
      text: `Hi ${user.username},\n\nSomeone asked to reset the password of your Camagru account. Open this link to choose a new one (valid for 1 hour):\n${url}\n\nIf it wasn't you, ignore this email. Your password stays the same.`,
      htmlBody: html`<p>Hi ${user.username},</p><p>Someone asked to reset the password of your Camagru account. The link is valid for 1 hour.</p>${button(url, 'Choose a new password')}<p>If it wasn't you, ignore this email. Your password stays the same.</p>`,
    });
  },

  confirmEmailChange(user, newEmail, token) {
    const url = `${APP_URL}/confirm-email?token=${encodeURIComponent(token)}`;
    return sendMail({
      to: newEmail,
      subject: 'Confirm your new Camagru email',
      text: `Hi ${user.username},\n\nOpen this link to use this address for your Camagru account (valid for 24 hours):\n${url}\n\nIf you didn't ask for this, ignore this email.`,
      htmlBody: html`<p>Hi ${user.username},</p><p>Confirm that you want to use this address for your Camagru account. The link is valid for 24 hours.</p>${button(url, 'Confirm my new email')}<p>If you didn't ask for this, ignore this email.</p>`,
    });
  },

  emailChangeRequested(user, newEmail) {
    return sendMail({
      to: user.email,
      subject: 'Your Camagru email is about to change',
      text: `Hi ${user.username},\n\nSomeone asked to change the email of your Camagru account to ${newEmail}. It will only change once that address is confirmed.\nIf it wasn't you, change your password right away.`,
      htmlBody: html`<p>Hi ${user.username},</p><p>Someone asked to change the email of your Camagru account to <strong>${newEmail}</strong>. It will only change once that address is confirmed.</p><p>If it wasn't you, change your password right away.</p>`,
    });
  },

  newComment({ author, commenter, imageId, body }) {
    const url = `${APP_URL}/images/${imageId}`;
    const excerpt = body.length > 300 ? `${body.slice(0, 300)}…` : body;
    return sendMail({
      to: author.email,
      subject: `${commenter} commented on your picture`,
      text: `Hi ${author.username},\n\n${commenter} commented on your picture:\n\n"${excerpt}"\n\nSee it here: ${url}\n\nYou can turn these emails off in your profile.`,
      htmlBody: html`<p>Hi ${author.username},</p><p><strong>${commenter}</strong> commented on your picture:</p><blockquote style="border-left: 3px solid #f5b700; margin: 0; padding: 4px 12px; white-space: pre-line;">${excerpt}</blockquote>${button(url, 'See the picture')}<p style="font-size: 13px; color: #6e6e73;">You can turn these emails off in your profile.</p>`,
    });
  },

  alreadyRegistered(user) {
    const url = `${APP_URL}/forgot-password`;
    return sendMail({
      to: user.email,
      subject: 'Someone tried to sign up with your email',
      text: `Hi ${user.username},\n\nSomeone tried to create a Camagru account with this email address, but you already have one.\nIf it was you and you forgot your password, reset it here:\n${url}\n\nOtherwise you can ignore this email.`,
      htmlBody: html`<p>Hi ${user.username},</p><p>Someone tried to create a Camagru account with this email address, but you already have one.</p><p>If it was you and you forgot your password, you can reset it:</p>${button(url, 'Reset my password')}<p>Otherwise you can ignore this email.</p>`,
    });
  },
};

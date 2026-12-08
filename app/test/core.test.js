import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, raw, escapeHtml } from '../src/core/view.js';
import { Router } from '../src/core/router.js';
import { parseCookies, parseMultipart, parseUrlEncoded, parseJson } from '../src/core/request.js';
import { rules, validate } from '../src/core/validator.js';

test('templates escape interpolated values', () => {
  const evil = '<script>alert("x")</script>';
  assert.equal(String(html`<p>${evil}</p>`), '<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</p>');
  assert.equal(String(html`<p>${raw('<b>ok</b>')}</p>`), '<p><b>ok</b></p>');
  assert.equal(String(html`<a title="${"' onmouseover='x"}">`), '<a title="&#39; onmouseover=&#39;x">');
  assert.equal(String(html`${[1, '<', null, false]}`), '1&lt;');
  assert.equal(escapeHtml('&'), '&amp;');
});

test('router matches params and methods', () => {
  const h = () => {};
  const r = new Router().get('/images/:id', h).post('/images/:id/like', h);
  assert.deepEqual(r.match('GET', '/images/42').params, { id: '42' });
  assert.equal(r.match('HEAD', '/images/42').handlers[0], h);
  assert.equal(r.match('POST', '/images/42').methodNotAllowed, true);
  assert.equal(r.match('GET', '/nope').handlers, null);
  assert.equal(r.match('GET', '/images/%E0%A4%A').handlers, null);
});

test('cookie and body parsing', () => {
  assert.deepEqual(parseCookies('a=1; b=hello%20world; a=2; bad=%E0'), { a: '1', b: 'hello world' });
  assert.deepEqual(parseUrlEncoded(Buffer.from('x=1&y=a+b&x=2')), { x: '1', y: 'a b' });
  assert.deepEqual(parseJson(Buffer.from('{"a":1}')), { a: 1 });
  assert.deepEqual(parseJson(Buffer.from('[1]')), {});
  assert.throws(() => parseJson(Buffer.from('{')));
});

test('multipart parsing extracts fields and binary files', () => {
  const boundary = '----WebKitFormBoundaryAbCdEf';
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="overlay"\r\n\r\ncat\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`),
    png,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const { fields, files } = parseMultipart(body, `multipart/form-data; boundary=${boundary}`);
  assert.deepEqual(fields, { overlay: 'cat' });
  assert.equal(files.length, 1);
  assert.equal(files[0].filename, 'a.png');
  assert.equal(files[0].contentType, 'image/png');
  assert.deepEqual(files[0].data, png);
  assert.throws(() => parseMultipart(Buffer.from('garbage'), 'multipart/form-data; boundary=q'));
  assert.throws(() => parseMultipart(body, 'multipart/form-data'));
});

test('validators', () => {
  assert.equal(rules.email('jad@example.com'), null);
  assert.notEqual(rules.email('not-an-email'), null);
  assert.notEqual(rules.email('a@b'), null);
  assert.equal(rules.username('jad_42'), null);
  assert.notEqual(rules.username('ab'), null);
  assert.notEqual(rules.username('<script>'), null);
  assert.equal(rules.password('Secret123'), null);
  assert.notEqual(rules.password('short1A'), null);
  assert.notEqual(rules.password('alllowercase1'), null);
  const result = validate({ email: [rules.required, rules.email], password: [rules.password] },
    { email: '  jad@example.com ', password: ' Secret123 ' });
  assert.equal(result.valid, true);
  assert.equal(result.values.email, 'jad@example.com');
  assert.equal(result.values.password, ' Secret123 ');
});

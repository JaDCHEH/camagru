import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/core/password.js';

test('scrypt hashes verify and are salted', async () => {
  const a = await hashPassword('Secret123');
  const b = await hashPassword('Secret123');
  assert.notEqual(a, b);
  assert.match(a, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await verifyPassword('Secret123', a), true);
  assert.equal(await verifyPassword('secret123', a), false);
  assert.equal(await verifyPassword('Secret123', 'garbage'), false);
});

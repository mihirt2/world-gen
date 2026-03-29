import test from 'node:test';
import assert from 'node:assert/strict';
import { withRetries } from '../src/retry.js';

test('withRetries retries until success', async () => {
  let attempts = 0;
  const result = await withRetries(async () => {
    attempts += 1;
    if (attempts < 3) throw new Error('retry');
    return 'ok';
  }, 3);

  assert.equal(result, 'ok');
  assert.equal(attempts, 3);
});

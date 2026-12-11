import assert from 'node:assert/strict';
import test from 'node:test';
import { filterMessage } from '../../src/lib/filter.ts';

test('blocks phone numbers written with Thai digits and separators', () => {
  assert.deepEqual(filterMessage('โทร ๐๘๑ - ๒๓๔ - ๕๖๗๘'), { ok: false, error: 'phone-number' });
});

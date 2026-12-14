import test from 'node:test';
import assert from 'node:assert/strict';
import { hasBadPercentEncoding } from './bad-path.js';

test('broken percent-encoding is caught', () => {
  for (const p of ['/cricket/abc%', '/category/%', '/author/x%', '/a%ZZb', '/x%e2%82']) {
    assert.equal(hasBadPercentEncoding(p), true, p);
  }
});

test('normal and correctly encoded addresses pass', () => {
  for (const p of ['/', '/cricket/abc', '/cricket/rs-%e2%82%b930000-crores', '/tag/a%2Fb', '/football/%F0%9F%98%80', '/x%25y']) {
    assert.equal(hasBadPercentEncoding(p), false, p);
  }
});

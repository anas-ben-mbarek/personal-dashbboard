import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeExternalUrl, safeExternalUrl } from './safeUrl.js';

test('normalizeExternalUrl accepts http and https URLs', () => {
  assert.equal(normalizeExternalUrl('https://example.com/path'), 'https://example.com/path');
  assert.equal(normalizeExternalUrl('http://localhost:3000'), 'http://localhost:3000/');
});

test('normalizeExternalUrl rejects scriptable or ambiguous URLs', () => {
  assert.equal(normalizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(normalizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(normalizeExternalUrl('example.com'), '');
});

test('safeExternalUrl returns null for unsafe links', () => {
  assert.equal(safeExternalUrl('https://example.com'), 'https://example.com/');
  assert.equal(safeExternalUrl('javascript:alert(1)'), null);
});

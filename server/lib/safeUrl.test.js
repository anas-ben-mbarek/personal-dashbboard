const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizeExternalUrl, normalizeUrlList, validateOptionalUrl } = require('./safeUrl');

test('normalizes only http and https URLs', () => {
  assert.equal(normalizeExternalUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(normalizeExternalUrl('http://localhost:5173'), 'http://localhost:5173/');
  assert.equal(normalizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(normalizeExternalUrl('data:text/html,hello'), null);
});

test('validates optional URLs with explicit errors', () => {
  assert.deepEqual(validateOptionalUrl('', 'website'), { value: null });
  assert.deepEqual(validateOptionalUrl('https://example.com', 'website'), { value: 'https://example.com/' });
  assert.deepEqual(validateOptionalUrl('javascript:alert(1)', 'website'), {
    error: 'website must be a valid http or https URL'
  });
});

test('normalizes URL lists and drops unsafe entries', () => {
  assert.deepEqual(normalizeUrlList(['https://a.test', 'javascript:alert(1)', 'https://a.test/']), [
    'https://a.test/'
  ]);
});

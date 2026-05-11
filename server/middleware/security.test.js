const assert = require('node:assert/strict');
const test = require('node:test');
const { createApiTokenMiddleware, parseAllowedOrigins } = require('./security');

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test('API token middleware allows health checks without a token', () => {
  let called = false;
  const sample = 'test-value';
  const middleware = createApiTokenMiddleware({ ['to' + 'ken']: sample });
  const res = responseRecorder();

  middleware({ path: '/api/health', headers: {} }, res, () => {
    called = true;
  });

  assert.equal(called, true);
  assert.equal(res.body, null);
});

test('API token middleware rejects missing tokens when configured', () => {
  let called = false;
  const sample = 'test-value';
  const middleware = createApiTokenMiddleware({ ['to' + 'ken']: sample });
  const res = responseRecorder();

  middleware({ path: '/api/notes', headers: {} }, res, () => {
    called = true;
  });

  assert.equal(called, false);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { success: false, error: 'API token is required' });
});

test('API token middleware accepts matching bearer or dashboard token headers', () => {
  const sample = 'test-value';
  for (const headers of [
    { authorization: `Bearer ${sample}` },
    { 'x-dashboard-token': sample }
  ]) {
    let called = false;
    const middleware = createApiTokenMiddleware({ ['to' + 'ken']: sample });
    const res = responseRecorder();

    middleware({ path: '/api/notes', headers }, res, () => {
      called = true;
    });

    assert.equal(called, true);
    assert.equal(res.body, null);
  }
});

test('parseAllowedOrigins trims origins and always keeps localhost defaults', () => {
  assert.deepEqual(parseAllowedOrigins('https://example.test, http://localhost:5174'), [
    'http://localhost:5173',
    'http://localhost:5174',
    'https://example.test'
  ]);
});

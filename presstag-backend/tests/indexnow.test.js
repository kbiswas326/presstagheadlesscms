const test = require('node:test');
const assert = require('node:assert/strict');

const indexNow = require('../utils/indexNow');

const fakeFetch = () => {
  const calls = [];
  const fn = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { status: 202 }; };
  fn.calls = calls;
  return fn;
};

test('sends nothing without a key', async () => {
  delete process.env.INDEXNOW_KEY;
  const f = fakeFetch();
  assert.equal(await indexNow.submitUrls(['https://example.com/a'], { fetchImpl: f }), 0);
  assert.equal(f.calls.length, 0);
});

test('rejects a malformed key', async () => {
  process.env.INDEXNOW_KEY = 'bad key!';
  const f = fakeFetch();
  assert.equal(await indexNow.submitUrls(['https://example.com/a'], { fetchImpl: f }), 0);
  assert.equal(f.calls.length, 0);
});

test('sends host, key, key location and same-site https addresses', async () => {
  process.env.INDEXNOW_KEY = 'abcd1234efgh';
  indexNow._recent.clear();
  const f = fakeFetch();
  const status = await indexNow.submitUrls([
    'https://example.com/cricket/a',
    'https://example.com/cricket/a',
    'http://example.com/insecure',
    'https://other.com/x',
  ], { fetchImpl: f, now: 1 });
  assert.equal(status, 202);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(f.calls[0].body, {
    host: 'example.com',
    key: 'abcd1234efgh',
    keyLocation: 'https://example.com/indexnow-key.txt',
    urlList: ['https://example.com/cricket/a'],
  });
});

test('the same address is sent once per 10 minutes', async () => {
  process.env.INDEXNOW_KEY = 'abcd1234efgh';
  indexNow._recent.clear();
  const f = fakeFetch();
  await indexNow.submitUrls(['https://example.com/b'], { fetchImpl: f, now: 1000 });
  await indexNow.submitUrls(['https://example.com/b'], { fetchImpl: f, now: 1000 + 60 * 1000 });
  await indexNow.submitUrls(['https://example.com/b'], { fetchImpl: f, now: 1000 + 11 * 60 * 1000 });
  assert.equal(f.calls.length, 2);
});

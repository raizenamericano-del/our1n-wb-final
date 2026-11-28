import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewOnceOf, textAndContext, supportedUrl } from '../web/core.js';
test('view-once wrapped, marked and plain', () => {
  const image = { viewOnce: true, caption: 'x' };
  assert.equal(viewOnceOf({ viewOnceMessageV2: { message: { imageMessage: {} } } }).kind, 'imageMessage');
  assert.equal(viewOnceOf({ ephemeralMessage: { message: { imageMessage: image } } }).media.caption, 'x');
  assert.equal(viewOnceOf({ videoMessage: {} }), null);
});
test('reply context unwrap', () => {
  const v = textAndContext({ ephemeralMessage: { message: { extendedTextMessage: { text: 'ambil', contextInfo: { stanzaId: 'abc' } } } } });
  assert.equal(v.text, 'ambil'); assert.equal(v.context.stanzaId, 'abc');
});
test('host allowlist rejects impostors and plain HTTP', () => {
  assert.ok(supportedUrl('https://vt.tiktok.com/abc/'));
  assert.ok(supportedUrl('https://youtu.be/abc'));
  assert.equal(supportedUrl('https://tiktok.com.evil.test/abc'), null);
  assert.equal(supportedUrl('http://tiktok.com/abc'), null);
  assert.equal(supportedUrl('https://tiktok.com@localhost/'), null);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/assets/film/[file].js';

function film(range, extra = {}) {
  const request = new Request('https://example.com/film.mp4', { headers: { Range: range, ...extra } });
  const env = { ASSETS: { fetch() {
    const stream = new ReadableStream({
      start(controller) {
        for (const chunk of ['012', '3456', '789']) controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    });
    return new Response(stream, { headers: { 'Content-Type': 'video/mp4', 'Content-Length': '10', ETag: '"v1"' } });
  } } };
  return onRequest({ request, env });
}

for (const [range, bytes, expected] of [
  ['0-1', '01', '0-1'], ['0-', '0123456789', '0-9'], ['2-8', '2345678', '2-8'],
  ['5-', '56789', '5-9'], ['-2', '89', '8-9'], ['7-99', '789', '7-9'],
]) test('film range ' + range, async () => {
  const response = await film('bytes=' + range);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('Content-Range'), 'bytes ' + expected + '/10');
  assert.equal(response.headers.get('Content-Length'), String(bytes.length));
  assert.equal(await response.text(), bytes);
});

test('invalid offsets and changed files', async () => {
  assert.equal((await film('bytes=10-')).status, 416);
  assert.equal((await film('bytes=0-1', { 'If-Range': '"old"' })).status, 200);
  assert.equal((await film('bytes=0-1,4-5')).status, 200);
});

test('Pages asset stream without Content-Length supports a Safari probe', async () => {
  const path = '/assets/film/arctic-drive.mp4';
  const request = new Request('https://example.com' + path, { headers: { Range: 'bytes=0-1' } });
  const env = { ASSETS: { fetch: () => new Response('0123', { headers: { 'Content-Type': 'video/mp4' } }) } };
  const response = await onRequest({ request, env });
  assert.equal(response.status, 206);
  assert.equal(await response.text(), '01');
});

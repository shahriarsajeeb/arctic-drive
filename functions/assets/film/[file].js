// Pages static assets ignore Range. Safari probes the first two bytes before playback.
// Only the game and README videos enter this function (see public/_routes.json).
import sizes from '../../../tools/film-sizes.json' with { type: 'json' };

export async function onRequest({ request, env }) {
  const asset = await env.ASSETS.fetch(request);
  if (asset.status !== 200 || !asset.headers.get('content-type')?.startsWith('video/mp4')) return asset;

  const headers = new Headers(asset.headers);
  headers.set('Accept-Ranges', 'bytes');
  const size = Number(headers.get('Content-Length')) || sizes[new URL(request.url).pathname];
  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range') || '');
  const validator = request.headers.get('If-Range');
  if (request.method !== 'GET' || !size || !range || (!range[1] && !range[2]) ||
      (validator && validator !== headers.get('ETag'))) {
    return new Response(asset.body, { headers });
  }

  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    await asset.body.cancel();
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }

  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  // Stream the common bytes=0- request straight through to the player.
  const body = start === 0 && end === size - 1 ? asset.body : await slice(asset.body, start, end);
  return new Response(body, { status: 206, headers });
}

// Stop reading at the requested byte. A two-byte probe never buffers the whole film.
async function slice(stream, start, end) {
  const result = new Uint8Array(end - start + 1);
  const reader = stream.getReader();
  let offset = 0;
  try {
    while (offset <= end) {
      const { done, value } = await reader.read();
      if (done) throw new Error('Truncated film');
      const from = Math.max(0, start - offset);
      if (from < value.length) result.set(value.subarray(from, end + 1 - offset), offset + from - start);
      offset += value.length;
    }
    return result;
  } finally {
    await reader.cancel();
  }
}

// Hosts compress scripts and pages on their way to the visitor, but rarely .bin or .glb files. Those are therefore stored
// packed (tools/pack.mjs) and unpacked here. Files that are not packed, or that the host has already unpacked, work as well.
export async function raw(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} did not load (${r.status})`);
  const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, Math.min(2, b.byteLength));
  if (h[0] !== 0x1f || h[1] !== 0x8b) return b;
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

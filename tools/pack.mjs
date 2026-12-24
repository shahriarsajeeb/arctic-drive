// Packs the large binary files in place (lossless; src/load.js unpacks them). Run it again after one of them was rebuilt:
//   node tools/pack.mjs [folder with the assets]
import fs from "node:fs";
import zlib from "node:zlib";
const dir = process.argv[2] || "public/assets";
for (const f of ["trees/trees.bin", "deer/reindeer.bin", "car/model3.glb", "car/body.glb"]) {
  const b = fs.readFileSync(`${dir}/${f}`);
  if (b[0] === 0x1f && b[1] === 0x8b) { console.log(`${f} is packed already`); continue; }
  const z = zlib.gzipSync(b, { level: 9 });
  if (!zlib.gunzipSync(z).equals(b)) throw new Error(`${f} did not survive packing`);
  fs.writeFileSync(`${dir}/${f}`, z);
  console.log(`${f}  ${(b.length / 1024).toFixed(0)} KB -> ${(z.length / 1024).toFixed(0)} KB`);
}

import { readdirSync, statSync } from 'node:fs';

const MiB = 1024 ** 2;
const files = readdirSync('dist', { recursive: true })
  .map(name => ({ name, stat: statSync('dist/' + name) }))
  .filter(file => file.stat.isFile())
  .sort((a, b) => b.stat.size - a.stat.size);
const size = bytes => (bytes / MiB).toFixed(2) + ' MiB';
console.log(`Pages build: ${files.length} files, ${size(files.reduce((sum, f) => sum + f.stat.size, 0))} total`);
console.log(`Largest: ${files[0].name} (${size(files[0].stat.size)})`);
if (files.length > 20000) throw new Error('Over the Pages Free plan file count limit');
for (const { name, stat } of files) {
  if (stat.size > 25 * MiB) throw new Error(name + ' exceeds the 25 MiB Pages limit');
}

import { readdir, readFile, access } from 'node:fs/promises';
import path from 'node:path';
const missing = new Set();
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) await walk(full);
    else if (/\.(html|css|js)$/.test(full)) {
      const text = await readFile(full, 'utf8');
      const candidates = full.endsWith('.html')
        ? [...text.matchAll(/(?:src|poster)=["']([^"']+)["']/g)].map((m) => m[1])
        : full.endsWith('.css')
          ? [...text.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1])
          : [];
      for (const reference of candidates) {
        if (!reference || /^(?:[a-z]+:|\/\/|#)/i.test(reference)) continue;
        const url = new URL(
          reference,
          `https://local.test/${path.relative('dist', full).split(path.sep).join('/')}`,
        );
        const target = path.join('dist', decodeURIComponent(url.pathname));
        try {
          await access(target);
        } catch {
          missing.add(url.pathname);
        }
      }
    }
  }
}
await walk('dist');
for (let frame = 20; frame <= 385; frame += 1) {
  const target = `images/home/hero/chain/${frame}.webp`;
  try {
    await access(path.join('dist', target));
  } catch {
    missing.add(`/${target}`);
  }
}
if (missing.size) {
  console.error(`Missing local assets (${missing.size}):\n${[...missing].sort().join('\n')}`);
  process.exitCode = 1;
} else console.log('Local src/poster/CSS resources and desktop sequence frames exist.');

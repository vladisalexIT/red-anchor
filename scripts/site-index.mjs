import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
export async function collectSearchPages(root = 'src/pages') {
  const entries = [];
  async function walk(dir) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) await walk(full);
      else if (item.name.endsWith('.njk.json')) {
        const value = JSON.parse(await readFile(full, 'utf8'));
        const page = value.page;
        if (!page?.title) continue;
        const route = path
          .relative(root, full)
          .split(path.sep)
          .join('/')
          .replace(/index\.njk\.json$/, '')
          .replace(/\.njk\.json$/, '/');
        if (/^(ui-kit|404|search)(\/|$)/.test(route)) continue;
        entries.push({
          title: page.title,
          description: page.description || page.intro || '',
          url: `/${route}`,
        });
      }
    }
  }
  await walk(root);
  return entries.sort((a, b) => a.url.localeCompare(b.url));
}
export function siteIndexPlugin() {
  return {
    name: 'redanchor-site-index',
    configureServer(server) {
      server.middlewares.use('/search-index.json', async (_request, response) => {
        try {
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(JSON.stringify(await collectSearchPages()));
        } catch {
          response.statusCode = 500;
          response.end('[]');
        }
      });
    },
    async generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'search-index.json',
        source: JSON.stringify(await collectSearchPages()),
      });
    },
    async writeBundle(options) {
      const { copyFile } = await import('node:fs/promises');
      await copyFile(
        path.join(options.dir || 'dist', '404/index.html'),
        path.join(options.dir || 'dist', '404.html'),
      );
    },
  };
}

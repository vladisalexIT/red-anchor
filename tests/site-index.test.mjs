import test from 'node:test';
import assert from 'node:assert/strict';
import { collectSearchPages } from '../scripts/site-index.mjs';
test('Search index contains published routes and unique same-origin URLs', async () => {
  const pages = await collectSearchPages();
  assert.ok(pages.some((page) => page.url === '/contacts/'));
  assert.ok(pages.some((page) => page.url === '/catalog/'));
  assert.equal(new Set(pages.map((page) => page.url)).size, pages.length);
  assert.ok(
    pages.every(
      (page) =>
        page.url.startsWith('/') &&
        !page.url.startsWith('//') &&
        page.title &&
        typeof page.description === 'string',
    ),
  );
  assert.ok(!pages.some((page) => /\/(404|ui-kit|search)\//.test(page.url)));
});

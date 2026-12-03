import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile('src/scripts/lib/request.ts', 'utf8');
async function request(env, response) {
  const code = ts.transpileModule(source.replaceAll('import.meta.env', JSON.stringify(env)), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  );
  const names = ['window', 'location', 'document', 'fetch'];
  const saved = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  Object.assign(globalThis, {
    window: { setTimeout, clearTimeout },
    location: { origin: 'https://site.test' },
    document: { querySelector: () => null },
    fetch: async () => {
      if (response instanceof Error) throw response;
      return response;
    },
  });
  try {
    return await module.sendRequest('callback', new FormData());
  } finally {
    names.forEach((name, i) => {
      if (saved[i]) Object.defineProperty(globalThis, name, saved[i]);
      else delete globalThis[name];
    });
  }
}
const live = { VITE_FORMS_MODE: 'live', VITE_CALLBACK_ENDPOINT: '/api/callback' };
test('demo does not need a backend', async () => {
  assert.equal((await request({ VITE_FORMS_MODE: 'demo' })).demo, true);
});
test('confirmed server response returns trimmed ID', async () => {
  assert.equal(
    (await request(live, { ok: true, json: async () => ({ requestId: ' ID-1 ' }) })).requestId,
    'ID-1',
  );
});
test('missing endpoint is not reported as success', async () => {
  await assert.rejects(request({}), /не подключена/);
});
test('external endpoints are rejected', async () => {
  await assert.rejects(request({ VITE_CALLBACK_ENDPOINT: 'https://other.test/api' }), /домене/);
});
test('too many attempts have an actionable error', async () => {
  await assert.rejects(request(live, { status: 429 }), /Слишком много/);
});
test('oversized request has an actionable error', async () => {
  await assert.rejects(request(live, { status: 413 }), /слишком большие/);
});
test('malformed JSON is not a success', async () => {
  await assert.rejects(
    request(live, {
      ok: true,
      json: async () => {
        throw new SyntaxError();
      },
    }),
    /некорректный ответ/,
  );
});
test('missing request ID is not a success', async () => {
  await assert.rejects(request(live, { ok: true, json: async () => ({}) }), /не подтвердил/);
});
test('network error has an actionable error', async () => {
  await assert.rejects(request(live, new TypeError('network')), /Нет соединения/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { request, setUnauthorizedHandler } from '../src/services/httpClient.js';

test('request parsea JSON y devuelve datos', async () => {
  globalThis.fetch = async () => ({
    status: 200,
    ok: true,
    json: async () => ({ ok: true }),
  });
  const data = await request('/api/test');
  assert.deepEqual(data, { ok: true });
});

test('request maneja 204 sin cuerpo', async () => {
  globalThis.fetch = async () => ({ status: 204, ok: true });
  assert.equal(await request('/api/test', { method: 'DELETE' }), null);
});

test('request lanza error con el mensaje del servidor', async () => {
  globalThis.fetch = async () => ({
    status: 400,
    ok: false,
    json: async () => ({ error: 'Datos inválidos.' }),
  });
  await assert.rejects(() => request('/api/test'), /Datos inválidos/);
});

test('request notifica 401 salvo con skipAuthRedirect', async () => {
  let calls = 0;
  setUnauthorizedHandler(() => {
    calls += 1;
  });
  globalThis.fetch = async () => ({
    status: 401,
    ok: false,
    json: async () => ({ error: 'No autorizado.' }),
  });

  await assert.rejects(() => request('/api/test'));
  assert.equal(calls, 1);

  await assert.rejects(() => request('/api/test', { skipAuthRedirect: true }));
  assert.equal(calls, 1);
});

test('request convierte fallo de red en mensaje amigable', async () => {
  globalThis.fetch = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(() => request('/api/test'), /conectar con el servidor/);
});

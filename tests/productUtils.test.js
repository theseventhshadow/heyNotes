import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseImportJson,
  serializeNotesJson,
  serializeNotesMarkdown,
} from '../src/utils/backup.js';
import { stripMarkdown, toggleMarkdownCheckbox } from '../src/utils/markdown.js';
import { resolveTheme } from '../src/utils/theme.js';

test('serializeNotesJson y parseImportJson hacen roundtrip válido', () => {
  const notes = [
    {
      title: 'Lista de compra',
      content: '- [ ] Café\n- [x] Pan',
      tags: ['casa', 'compras'],
      favorite: true,
      color: 'green',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
  ];
  const json = serializeNotesJson(notes);
  const imported = parseImportJson(json);

  assert.equal(imported.length, 1);
  assert.equal(imported[0].title, 'Lista de compra');
  assert.deepEqual(imported[0].tags, ['casa', 'compras']);
  assert.equal(imported[0].favorite, true);
  assert.equal(imported[0].color, 'green');
});

test('parseImportJson rechaza JSON inválido o sin notas', () => {
  assert.throws(() => parseImportJson('{no valido'), /JSON válido/);
  assert.throws(() => parseImportJson('{}'), /lista de notas/);
  assert.throws(() => parseImportJson('{"notes":[{"title":""}]}'), /importables/);
});

test('serializeNotesMarkdown genera salida legible con metadatos', () => {
  const md = serializeNotesMarkdown([
    {
      title: 'Ideas',
      content: 'Contenido **clave**',
      tags: ['trabajo'],
      favorite: true,
      color: 'yellow',
    },
  ]);
  assert.match(md, /^# Ideas/m);
  assert.match(md, /Favorita/);
  assert.match(md, /#trabajo/);
  assert.match(md, /Contenido \*\*clave\*\*/);
});

test('toggleMarkdownCheckbox alterna la casilla indicada sin alterar otras líneas', () => {
  const source = '- [ ] Primera\n- [x] Segunda\nTexto normal';
  assert.equal(
    toggleMarkdownCheckbox(source, 0, true),
    '- [x] Primera\n- [x] Segunda\nTexto normal',
  );
  assert.equal(
    toggleMarkdownCheckbox(source, 1, false),
    '- [ ] Primera\n- [ ] Segunda\nTexto normal',
  );
  assert.equal(toggleMarkdownCheckbox(source, 99, true), source);
});

test('stripMarkdown limpia la sintaxis básica para extractos', () => {
  const source =
    '# Título\nTexto **en negrita** y *cursiva*\n- [ ] Pendiente\n- [x] Hecho\n[Sitio](https://example.com)';
  assert.equal(
    stripMarkdown(source),
    'Título Texto en negrita y cursiva ☐ Pendiente ☑ Hecho Sitio',
  );
  assert.equal(stripMarkdown(''), '');
});

test('resolveTheme respeta light, dark y system con matchMedia', (t) => {
  const prevWindow = globalThis.window;
  t.after(() => {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  });

  assert.equal(resolveTheme('light'), 'light');
  assert.equal(resolveTheme('dark'), 'dark');

  globalThis.window = {
    matchMedia: () => ({ matches: true }),
  };
  assert.equal(resolveTheme('system'), 'dark');

  globalThis.window = {
    matchMedia: () => ({ matches: false }),
  };
  assert.equal(resolveTheme('system'), 'light');
});

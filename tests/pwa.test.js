import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

test('manifest.webmanifest cumple requisitos básicos de instalación PWA', () => {
  const manifestPath = join(process.cwd(), 'public', 'manifest.webmanifest');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name);
  assert.ok(manifest.start_url);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const sizes = new Set(manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}:${icon.type}`));
  assert.ok(sizes.has('192x192:any:image/png'));
  assert.ok(sizes.has('512x512:any:image/png'));
  assert.ok(sizes.has('512x512:maskable:image/png'));

  for (const icon of manifest.icons) {
    const filePath = join(process.cwd(), 'public', icon.src.replace(/^\//, ''));
    assert.equal(existsSync(filePath), true, `Falta el icono ${icon.src}`);
  }
});

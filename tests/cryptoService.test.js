import test from 'node:test';
import assert from 'node:assert/strict';
import { createCryptoService } from '../src/services/cryptoService.js';

test('cifra y descifra texto con la clave maestra', async () => {
  const service = createCryptoService();
  const metadata = await service.createEncryptionMetadata('contraseña-segura');
  assert.ok(metadata.encryptionSalt);
  assert.ok(metadata.encryptedDataKey);
  assert.equal(service.isUnlocked(), true);

  const encrypted = await service.encryptText('hola mundo');
  assert.notEqual(encrypted, 'hola mundo');
  assert.equal(await service.decryptText(encrypted), 'hola mundo');
});

test('desbloquea con la contraseña correcta y falla con la incorrecta', async () => {
  const service = createCryptoService();
  const metadata = await service.createEncryptionMetadata('clave-correcta');
  const encrypted = await service.encryptText('secreto');

  const second = createCryptoService();
  await assert.rejects(() => second.unlockEncryption('incorrecta', metadata));
  await second.unlockEncryption('clave-correcta', metadata);
  assert.equal(await second.decryptText(encrypted), 'secreto');
});

test('cambiar contraseña re-envuelve la clave sin perder notas', async () => {
  const service = createCryptoService();
  await service.createEncryptionMetadata('vieja');
  const encrypted = await service.encryptText('nota importante');
  const newMetadata = await service.preparePasswordChange('nueva');

  const other = createCryptoService();
  await assert.rejects(() => other.unlockEncryption('vieja', newMetadata));
  await other.unlockEncryption('nueva', newMetadata);
  assert.equal(await other.decryptText(encrypted), 'nota importante');

  service.clearEncryptionKey();
  assert.equal(service.isUnlocked(), false);
  await assert.rejects(() => service.encryptText('sin clave'));
});

test('rechaza contenido cifrado con formato inválido', async () => {
  const service = createCryptoService();
  await service.createEncryptionMetadata('clave');
  await assert.rejects(() => service.decryptText('sin-punto'), /no es válido/);
});

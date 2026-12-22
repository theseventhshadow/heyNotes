import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidUsername,
  normalizeUsername,
  usernameKey,
  isValidPassword,
  isValidEncryptionMetadata,
  isValidEncryptedNote,
  isValidNoteColor,
} from '../api/_lib/validation.js';

test('valida y normaliza nombres de usuario', () => {
  assert.equal(isValidUsername('ana.garcia'), true);
  assert.equal(isValidUsername('  Ana_123  '), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(isValidUsername('a'.repeat(31)), false);
  assert.equal(isValidUsername('con espacio'), false);
  assert.equal(normalizeUsername('  Ana  '), 'Ana');
  assert.equal(usernameKey('  Ana  '), 'ana');
});

test('valida contraseñas', () => {
  assert.equal(isValidPassword('12345678'), true);
  assert.equal(isValidPassword('1234567'), false);
  assert.equal(isValidPassword('x'.repeat(73)), false);
  assert.equal(isValidPassword(12345678), false);
});

test('valida metadata de cifrado', () => {
  const valid = {
    encryptionSalt: 'a'.repeat(22),
    encryptedDataKey: `${'b'.repeat(16)}.${'c'.repeat(64)}`,
  };
  assert.equal(isValidEncryptionMetadata(valid), true);
  assert.equal(isValidEncryptionMetadata({ ...valid, encryptionSalt: 'corto' }), false);
  assert.equal(isValidEncryptionMetadata({ ...valid, encryptedDataKey: 'sin-punto' }), false);
});

test('valida notas cifradas y colores', () => {
  assert.equal(isValidEncryptedNote({ title: 'titulo', content: 'contenido' }), true);
  assert.equal(isValidEncryptedNote({ title: '', content: 'contenido' }), false);
  assert.equal(isValidEncryptedNote({ title: 'x'.repeat(2001), content: '' }), false);
  assert.equal(isValidEncryptedNote({ title: 't', content: 'c', tags: 'x'.repeat(2001) }), false);
  assert.equal(isValidNoteColor('yellow'), true);
  assert.equal(isValidNoteColor('negro'), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePasswordStrength } from '../src/utils/passwordStrength.js';

test('evaluatePasswordStrength clasifica vacío, débil, aceptable, fuerte y muy fuerte', () => {
  assert.equal(evaluatePasswordStrength('').score, 0);
  assert.equal(evaluatePasswordStrength('').level, 'empty');

  assert.equal(evaluatePasswordStrength('abc').level, 'weak');
  assert.equal(evaluatePasswordStrength('12345678').level, 'weak');
  assert.equal(evaluatePasswordStrength('password123').level, 'weak');

  assert.equal(evaluatePasswordStrength('abcdefgh').level, 'weak');
  assert.equal(evaluatePasswordStrength('Abcdefgh').level, 'fair');
  assert.equal(evaluatePasswordStrength('Abcdefgh1').level, 'fair');

  assert.equal(evaluatePasswordStrength('Abcdefgh1234').level, 'good');
  assert.equal(evaluatePasswordStrength('MiClave!Segura2026').level, 'strong');
});

test('evaluatePasswordStrength penaliza repeticiones excesivas', () => {
  const repeated = evaluatePasswordStrength('AAAA1111aaaa');
  const varied = evaluatePasswordStrength('Abc9Xyz2Qwe7');
  assert.ok(repeated.score < varied.score);
});

const STRENGTH_META = [
  { level: 'empty', label: '' },
  { level: 'weak', label: 'Contraseña débil' },
  { level: 'fair', label: 'Contraseña aceptable' },
  { level: 'good', label: 'Contraseña fuerte' },
  { level: 'strong', label: 'Contraseña muy fuerte' },
];

export function evaluatePasswordStrength(password = '') {
  const value = typeof password === 'string' ? password : '';
  if (!value) {
    return { score: 0, level: 'empty', label: '', feedback: 'Mínimo 8 caracteres.' };
  }

  let points = 0;
  if (value.length >= 8) points += 1;
  if (value.length >= 12) points += 1;
  if (value.length >= 16) points += 1;

  const hasLower = /[a-z]/.test(value);
  const hasUpper = /[A-Z]/.test(value);
  const hasDigit = /\d/.test(value);
  const hasSymbol = /[^A-Za-z0-9]/.test(value);
  const variety = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;

  if (variety >= 2) points += 1;
  if (variety >= 3) points += 1;
  if (variety === 4) points += 1;

  if (/(.)\1{3,}/.test(value)) points -= 1;
  if (/^(password|contraseña|12345678|qwerty)/i.test(value)) points = 0;

  let score;
  if (value.length < 8 || points <= 1) score = 1;
  else if (points <= 3) score = 2;
  else if (points <= 4) score = 3;
  else score = 4;

  const hints = [];
  if (value.length < 8) hints.push('usa al menos 8 caracteres');
  else if (value.length < 12) hints.push('mejor con 12 o más caracteres');
  if (!hasUpper || !hasLower) hints.push('combina mayúsculas y minúsculas');
  if (!hasDigit) hints.push('añade un número');
  if (!hasSymbol) hints.push('añade un símbolo');

  const meta = STRENGTH_META[score];
  const feedback =
    hints.length > 0 && score < 4
      ? `${meta.label}: ${hints.slice(0, 2).join(' y ')}.`
      : `${meta.label}.`;

  return { score, level: meta.level, label: meta.label, feedback };
}

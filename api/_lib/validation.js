export const NOTE_COLORS = ['default', 'yellow', 'green', 'blue', 'pink', 'purple'];

export const LIMITS = {
  usernameMin: 3,
  usernameMax: 30,
  passwordMin: 8,
  passwordMax: 72,
  loginPasswordMax: 200,
  noteTitleCipher: 2000,
  noteContentCipher: 600000,
  noteTagsCipher: 2000,
};

const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,30}$/;
const SALT_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const ENCRYPTED_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}\.[A-Za-z0-9_-]{16,256}$/;

export function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function usernameKey(value) {
  return normalizeUsername(value).toLowerCase();
}

export function isValidUsername(value) {
  const normalized = normalizeUsername(value);
  return (
    normalized.length >= LIMITS.usernameMin &&
    normalized.length <= LIMITS.usernameMax &&
    USERNAME_PATTERN.test(normalized)
  );
}

export function isValidPassword(value) {
  return (
    typeof value === 'string' &&
    value.length >= LIMITS.passwordMin &&
    value.length <= LIMITS.passwordMax
  );
}

export function isValidEncryptionMetadata({ encryptionSalt, encryptedDataKey }) {
  return (
    typeof encryptionSalt === 'string' &&
    SALT_PATTERN.test(encryptionSalt) &&
    typeof encryptedDataKey === 'string' &&
    ENCRYPTED_KEY_PATTERN.test(encryptedDataKey)
  );
}

export function isValidNoteColor(value) {
  return NOTE_COLORS.includes(value);
}

export function isValidEncryptedNote({ title, content, tags = '' }) {
  return (
    typeof title === 'string' &&
    title.length > 0 &&
    title.length <= LIMITS.noteTitleCipher &&
    typeof content === 'string' &&
    content.length <= LIMITS.noteContentCipher &&
    typeof tags === 'string' &&
    tags.length <= LIMITS.noteTagsCipher
  );
}

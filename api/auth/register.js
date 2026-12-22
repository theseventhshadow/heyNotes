import bcrypt from 'bcryptjs';
import { getDb } from '../_lib/db.js';
import { createSession } from '../_lib/auth.js';
import { sendError, sendMethodNotAllowed, sendServerError } from '../_lib/http.js';
import { enforceRateLimits, getClientIp } from '../_lib/rateLimit.js';
import { enforceSameOrigin } from '../_lib/security.js';
import {
  isValidEncryptionMetadata,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  LIMITS,
} from '../_lib/validation.js';

const REGISTER_WINDOW_MS = 60 * 60 * 1000;
const REGISTER_IP_LIMIT = 10;

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendMethodNotAllowed(res);
  if (!enforceSameOrigin(req, res)) return;

  try {
    if (
      !(await enforceRateLimits(res, [
        {
          key: `register:ip:${getClientIp(req)}`,
          limit: REGISTER_IP_LIMIT,
          windowMs: REGISTER_WINDOW_MS,
        },
      ]))
    )
      return;

    const { username, password, confirmPassword, encryptionSalt, encryptedDataKey } =
      req.body || {};
    const normalizedUsername = normalizeUsername(username);
    if (!isValidUsername(normalizedUsername) || !isValidPassword(password)) {
      return sendError(
        res,
        400,
        `Usuario de ${LIMITS.usernameMin}-${LIMITS.usernameMax} caracteres (letras, números, . _ -) y una contraseña de entre ${LIMITS.passwordMin} y ${LIMITS.passwordMax} caracteres son obligatorios.`,
      );
    }
    if (confirmPassword !== undefined && confirmPassword !== password) {
      return sendError(res, 400, 'Las contraseñas no coinciden.');
    }
    if (!isValidEncryptionMetadata({ encryptionSalt, encryptedDataKey })) {
      return sendError(res, 400, 'Faltan o no son válidos los datos de cifrado.');
    }

    const db = await getDb();
    const passwordHash = await bcrypt.hash(password, 12);
    const user = {
      username: normalizedUsername,
      usernameLower: normalizedUsername.toLowerCase(),
      passwordHash,
      theme: 'light',
      encryptionSalt,
      encryptedDataKey,
      createdAt: new Date(),
    };
    const result = await db.collection('users').insertOne(user);
    await createSession(res, result.insertedId.toString());

    return res.status(201).json({
      user: {
        id: result.insertedId.toString(),
        username: user.username,
        theme: user.theme,
        encryptionSalt: user.encryptionSalt,
        encryptedDataKey: user.encryptedDataKey,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(
        res,
        409,
        'No se pudo crear la cuenta con esos datos. Prueba con otro nombre de usuario.',
      );
    }
    return sendServerError(res, error, 'No se pudo crear la cuenta.');
  }
}

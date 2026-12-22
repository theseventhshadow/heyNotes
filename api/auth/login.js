import bcrypt from 'bcryptjs';
import { getDb } from '../_lib/db.js';
import { createSession } from '../_lib/auth.js';
import { sendError, sendMethodNotAllowed, sendServerError } from '../_lib/http.js';
import { enforceRateLimits, getClientIp } from '../_lib/rateLimit.js';
import { enforceSameOrigin } from '../_lib/security.js';
import { usernameKey, LIMITS } from '../_lib/validation.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_LIMIT = 20;
const LOGIN_USER_LIMIT = 10;

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendMethodNotAllowed(res);
  if (!enforceSameOrigin(req, res)) return;

  try {
    const { username, password } = req.body || {};
    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      password.length > LIMITS.loginPasswordMax
    ) {
      return sendError(res, 400, 'Usuario o contraseña incorrectos.');
    }
    const normalizedUsername = usernameKey(username);

    const rules = [
      { key: `login:ip:${getClientIp(req)}`, limit: LOGIN_IP_LIMIT, windowMs: LOGIN_WINDOW_MS },
    ];
    if (normalizedUsername) {
      rules.push({
        key: `login:user:${normalizedUsername}`,
        limit: LOGIN_USER_LIMIT,
        windowMs: LOGIN_WINDOW_MS,
      });
    }
    if (!(await enforceRateLimits(res, rules))) return;

    const db = await getDb();
    const user = normalizedUsername
      ? await db.collection('users').findOne({ usernameLower: normalizedUsername })
      : null;
    const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;

    if (!user || !passwordMatches) {
      return sendError(res, 401, 'Usuario o contraseña incorrectos.');
    }

    await createSession(res, user._id.toString());
    return res.status(200).json({
      user: {
        id: user._id.toString(),
        username: user.username,
        theme: user.theme || 'light',
        encryptionSalt: user.encryptionSalt,
        encryptedDataKey: user.encryptedDataKey,
      },
    });
  } catch (error) {
    return sendServerError(res, error, 'No se pudo iniciar sesión.');
  }
}

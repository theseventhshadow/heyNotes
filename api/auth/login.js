import bcrypt from 'bcryptjs';
import { getDb } from '../_lib/db.js';
import { createSession, sendMethodNotAllowed } from '../_lib/auth.js';
import { enforceRateLimits, getClientIp } from '../_lib/rateLimit.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_LIMIT = 20;
const LOGIN_EMAIL_LIMIT = 10;

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendMethodNotAllowed(res);

  try {
    const { email, password } = req.body || {};
    const normalizedEmail = email?.trim().toLowerCase();

    const rules = [{ key: `login:ip:${getClientIp(req)}`, limit: LOGIN_IP_LIMIT, windowMs: LOGIN_WINDOW_MS }];
    if (normalizedEmail) {
      rules.push({ key: `login:email:${normalizedEmail}`, limit: LOGIN_EMAIL_LIMIT, windowMs: LOGIN_WINDOW_MS });
    }
    if (!(await enforceRateLimits(res, rules))) return;

    const db = await getDb();
    const user = normalizedEmail ? await db.collection('users').findOne({ email: normalizedEmail }) : null;
    const passwordMatches = user ? await bcrypt.compare(password || '', user.passwordHash) : false;

    if (!user || !passwordMatches) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    await createSession(res, user._id.toString());
    return res.status(200).json({
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        theme: user.theme || 'light',
        encryptionSalt: user.encryptionSalt,
        encryptedDataKey: user.encryptedDataKey,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo iniciar sesión.' });
  }
}

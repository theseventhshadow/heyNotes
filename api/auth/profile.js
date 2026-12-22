import bcrypt from 'bcryptjs';
import { ObjectId } from 'mongodb';
import { getDb } from '../_lib/db.js';
import {
  clearSessionCookie,
  createSession,
  getAuthenticatedUser,
  invalidateUserSessions,
} from '../_lib/auth.js';
import { sendError, sendMethodNotAllowed, sendServerError } from '../_lib/http.js';
import { enforceSameOrigin } from '../_lib/security.js';
import {
  isValidEncryptionMetadata,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  LIMITS,
} from '../_lib/validation.js';

function serializeUser(user) {
  return {
    id: user._id.toString(),
    username: user.username,
    theme: user.theme || 'light',
    encryptionSalt: user.encryptionSalt,
    encryptedDataKey: user.encryptedDataKey,
  };
}

export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return sendMethodNotAllowed(res, 'PATCH, DELETE');
  if (!enforceSameOrigin(req, res)) return;

  try {
    const authenticatedUser = await getAuthenticatedUser(req);
    if (!authenticatedUser) return sendError(res, 401, 'Necesitas iniciar sesión.');

    const { action, currentPassword } = req.body || {};
    const db = await getDb();
    const users = db.collection('users');
    const user = await users.findOne({ _id: new ObjectId(authenticatedUser.id) });
    if (!user) return sendError(res, 401, 'Necesitas iniciar sesión.');

    if (req.method === 'DELETE') {
      if (typeof currentPassword !== 'string' || !currentPassword) {
        return sendError(res, 400, 'La contraseña actual es obligatoria.');
      }
      if (currentPassword.length > LIMITS.loginPasswordMax) {
        return sendError(res, 401, 'La contraseña actual no es correcta.');
      }
      const passwordMatches = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!passwordMatches) return sendError(res, 401, 'La contraseña actual no es correcta.');

      await Promise.all([
        db.collection('notes').deleteMany({ userId: user._id }),
        db.collection('sessions').deleteMany({ userId: user._id }),
        users.deleteOne({ _id: user._id }),
      ]);
      clearSessionCookie(res);
      return res.status(204).end();
    }

    if (action === 'theme') {
      const { theme } = req.body || {};
      if (!['light', 'dark', 'system'].includes(theme)) {
        return sendError(res, 400, 'Tema no válido.');
      }

      const result = await users.findOneAndUpdate(
        { _id: user._id },
        { $set: { theme } },
        { returnDocument: 'after' },
      );
      return res.status(200).json({ user: serializeUser(result) });
    }

    if (typeof currentPassword !== 'string' || !currentPassword) {
      return sendError(res, 400, 'La contraseña actual es obligatoria.');
    }
    if (currentPassword.length > LIMITS.loginPasswordMax) {
      return sendError(res, 401, 'La contraseña actual no es correcta.');
    }

    const passwordMatches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!passwordMatches) return sendError(res, 401, 'La contraseña actual no es correcta.');

    if (action === 'encryption-init') {
      const { encryptionSalt, encryptedDataKey } = req.body || {};
      if (!isValidEncryptionMetadata({ encryptionSalt, encryptedDataKey })) {
        return sendError(res, 400, 'Faltan o no son válidos los datos de cifrado.');
      }

      const result = await users.findOneAndUpdate(
        { _id: user._id, encryptionSalt: { $exists: false }, encryptedDataKey: { $exists: false } },
        { $set: { encryptionSalt, encryptedDataKey } },
        { returnDocument: 'after' },
      );
      return res.status(200).json({ user: serializeUser(result || user) });
    }

    if (action === 'username') {
      const { username } = req.body || {};
      const normalizedUsername = normalizeUsername(username);

      if (!isValidUsername(normalizedUsername)) {
        return sendError(
          res,
          400,
          `El usuario debe tener entre ${LIMITS.usernameMin} y ${LIMITS.usernameMax} caracteres (letras, números, . _ -).`,
        );
      }

      const result = await users.findOneAndUpdate(
        { _id: user._id },
        { $set: { username: normalizedUsername, usernameLower: normalizedUsername.toLowerCase() } },
        { returnDocument: 'after' },
      );
      return res.status(200).json({ user: serializeUser(result) });
    }

    if (action === 'password') {
      const { newPassword, confirmPassword } = req.body || {};
      if (!isValidPassword(newPassword)) {
        return sendError(
          res,
          400,
          `La nueva contraseña debe tener entre ${LIMITS.passwordMin} y ${LIMITS.passwordMax} caracteres.`,
        );
      }
      if (newPassword !== confirmPassword) {
        return sendError(res, 400, 'Las nuevas contraseñas no coinciden.');
      }

      const { encryptionSalt, encryptedDataKey } = req.body || {};
      if (!isValidEncryptionMetadata({ encryptionSalt, encryptedDataKey })) {
        return sendError(res, 400, 'Debes desbloquear tus notas antes de cambiar la contraseña.');
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);
      const result = await users.findOneAndUpdate(
        { _id: user._id },
        { $set: { passwordHash, encryptionSalt, encryptedDataKey } },
        { returnDocument: 'after' },
      );
      await invalidateUserSessions(user._id);
      await createSession(res, user._id.toString());
      return res.status(200).json({ user: serializeUser(result) });
    }

    return sendError(res, 400, 'Operación de perfil no válida.');
  } catch (error) {
    if (error.code === 11000) return sendError(res, 409, 'Ese nombre de usuario ya está en uso.');
    return sendServerError(res, error, 'No se pudo actualizar el perfil.');
  }
}

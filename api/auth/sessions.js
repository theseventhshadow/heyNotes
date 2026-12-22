import { ObjectId } from 'mongodb';
import {
  getAuthenticatedUser,
  invalidateOtherSessions,
  invalidateSessionById,
  listUserSessions,
} from '../_lib/auth.js';
import { sendError, sendMethodNotAllowed, sendServerError } from '../_lib/http.js';
import { enforceSameOrigin } from '../_lib/security.js';

export default async function handler(req, res) {
  if (!['GET', 'DELETE'].includes(req.method)) return sendMethodNotAllowed(res, 'GET, DELETE');
  if (!enforceSameOrigin(req, res)) return;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return sendError(res, 401, 'Necesitas iniciar sesión.');

    if (req.method === 'GET') {
      const sessions = await listUserSessions(req, user.id);
      return res.status(200).json({ sessions });
    }

    const sessionId = req.query?.id ?? req.body?.id;
    if (sessionId !== undefined && sessionId !== null && sessionId !== '') {
      if (!ObjectId.isValid(sessionId)) {
        return sendError(res, 400, 'Identificador de sesión inválido.');
      }
      const result = await invalidateSessionById(req, user.id, sessionId);
      if (!result.found) return sendError(res, 404, 'Sesión no encontrada.');
      if (result.current) {
        return sendError(res, 400, 'No puedes cerrar la sesión actual desde aquí.');
      }
      return res.status(200).json({ revoked: 1 });
    }

    const revoked = await invalidateOtherSessions(req, user.id);
    return res.status(200).json({ revoked });
  } catch (error) {
    return sendServerError(res, error, 'No se pudieron gestionar las sesiones.');
  }
}

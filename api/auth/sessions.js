import { ObjectId } from 'mongodb';
import {
  getAuthenticatedUser,
  invalidateOtherSessions,
  invalidateSessionById,
  listUserSessions,
} from '../_lib/auth.js';
import { enforceSameOrigin } from '../_lib/security.js';

export default async function handler(req, res) {
  if (!['GET', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, DELETE');
    return res.status(405).json({ error: 'Método no permitido.' });
  }
  if (!enforceSameOrigin(req, res)) return;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Necesitas iniciar sesión.' });

    if (req.method === 'GET') {
      const sessions = await listUserSessions(req, user.id);
      return res.status(200).json({ sessions });
    }

    const sessionId = req.query?.id ?? req.body?.id;
    if (sessionId !== undefined && sessionId !== null && sessionId !== '') {
      if (!ObjectId.isValid(sessionId)) {
        return res.status(400).json({ error: 'Identificador de sesión inválido.' });
      }
      const result = await invalidateSessionById(req, user.id, sessionId);
      if (!result.found) return res.status(404).json({ error: 'Sesión no encontrada.' });
      if (result.current) {
        return res.status(400).json({ error: 'No puedes cerrar la sesión actual desde aquí.' });
      }
      return res.status(200).json({ revoked: 1 });
    }

    const revoked = await invalidateOtherSessions(req, user.id);
    return res.status(200).json({ revoked });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudieron gestionar las sesiones.' });
  }
}

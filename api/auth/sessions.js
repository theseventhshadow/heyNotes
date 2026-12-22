import {
  getAuthenticatedUser,
  invalidateOtherSessions,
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

    const revoked = await invalidateOtherSessions(req, user.id);
    return res.status(200).json({ revoked });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudieron gestionar las sesiones.' });
  }
}

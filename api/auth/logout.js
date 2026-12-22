import { destroySession } from '../_lib/auth.js';
import { sendMethodNotAllowed, sendServerError } from '../_lib/http.js';
import { enforceSameOrigin } from '../_lib/security.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendMethodNotAllowed(res);
  if (!enforceSameOrigin(req, res)) return;

  try {
    await destroySession(req, res);
    return res.status(204).end();
  } catch (error) {
    return sendServerError(res, error, 'No se pudo cerrar la sesión.');
  }
}

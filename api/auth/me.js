import { getAuthenticatedUser } from '../_lib/auth.js';
import { sendError, sendMethodNotAllowed, sendServerError } from '../_lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendMethodNotAllowed(res, 'GET');

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return sendError(res, 401, 'Sesión no válida.');
    return res.status(200).json({ user });
  } catch (error) {
    return sendServerError(res, error, 'No se pudo recuperar la sesión.');
  }
}

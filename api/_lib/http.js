export function sendError(res, status, message, headers = {}) {
  Object.entries(headers).forEach(([key, value]) => res.setHeader(key, value));
  return res.status(status).json({ error: message });
}

export function sendMethodNotAllowed(res, allow = 'POST') {
  res.setHeader('Allow', allow);
  return sendError(res, 405, 'Método no permitido.');
}

export function sendServerError(res, error, message, context = '') {
  console.error(context || message, error);
  return sendError(res, 500, message);
}

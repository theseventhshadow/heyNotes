const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;

  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  if (!hostHeader) return false;

  const host = String(hostHeader).split(',')[0].trim();
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function enforceSameOrigin(req, res) {
  if (SAFE_METHODS.has(req.method) || isSameOrigin(req)) return true;
  res.status(403).json({ error: 'Origen no permitido.' });
  return false;
}

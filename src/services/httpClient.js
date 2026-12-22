let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export async function request(path, options = {}) {
  const { skipAuthRedirect = false, ...fetchOptions } = options;

  let response;
  try {
    response = await fetch(path, {
      ...fetchOptions,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...fetchOptions.headers },
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Comprueba tu conexión.');
  }

  let data = null;
  if (response.status !== 204) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (response.status === 401 && !skipAuthRedirect) {
    unauthorizedHandler?.();
  }

  if (!response.ok) {
    throw new Error(data?.error || 'No se pudo completar la solicitud.');
  }
  return data;
}

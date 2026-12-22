# Mejoras propuestas para heyNotes

Listado de mejoras agrupadas por tipo, basado en una revisión del código actual (frontend, API serverless y cifrado).

---

## 1. Seguridad y correctitud

- [x] **Rate limiting en login y registro** (`api/auth/login.js`, `api/auth/register.js`): implementado con colección `rate_limits` en MongoDB (TTL) y límites por IP y usuario (`api/_lib/rateLimit.js`).
- [x] **Guardar solo el hash de los tokens de sesión** (`api/_lib/auth.js`): implementado con SHA-256 (`tokenHash`). Las sesiones existentes quedan invalidadas.
- [x] **Invalidar otras sesiones al cambiar la contraseña**: tras `action === 'password'` en `api/auth/profile.js` se eliminan todas las sesiones del usuario y se crea una nueva para el dispositivo actual.
- [x] **Validación de entrada en el backend** (`api/_lib/validation.js`):
  - Límites de longitud para `title` y `content` cifrados de notas (2000 / 600000 caracteres).
  - Validación de formato y longitud de usuario (3–30, `A-Za-z0-9._-`, insensible a mayúsculas).
  - Validación del formato de `encryptionSalt` y `encryptedDataKey` en registro, `encryption-init` y cambio de contraseña.
  - Límites de longitud para contraseña (8–72).
- [x] **Protección CSRF / verificación de `Origin`** (`api/_lib/security.js`): aplicada a todos los endpoints mutantes, además de `SameSite=Lax`.
- [x] **Cabeceras de seguridad en `vercel.json`**: CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- [ ] **Recuperación de contraseña**: hoy no existe. Con cifrado E2E debe diseñarse con cuidado; pendiente de definir el mecanismo elegido (el email fue eliminado del modelo de cuenta).
- [ ] **Límite de sesiones activas por usuario** y opción "cerrar sesión en todos los dispositivos".
- [x] **Corregir `unlockEncryption` con usuarios legacy sin metadata** (`src/services/authService.js`): ahora `encryption-init` exige y verifica la contraseña actual en el servidor; si falla, se limpia la clave en memoria.
- [ ] **Definir política de clave en memoria**: hoy `dataKey` vive solo en memoria y se pide la contraseña en cada recarga. Documentarlo o, alternativamente, guardar la clave en `sessionStorage` con expiración.
- [x] **Migración de notas legacy tolerante a fallos parciales** (`src/services/notesService.js`): usa `Promise.allSettled`; si falla la migración de una nota legacy, se muestra su contenido original sin abortar el resto.
- [ ] **Enumeración de usuarios en registro**: `register` devuelve 409 "Ese nombre de usuario ya está en uso". Evaluar si se desea suavizar.

---

## 2. Funcionalidad (producto)

- [ ] **Búsqueda de notas** por título y contenido (en cliente, ya que el texto está cifrado).
- [ ] **Etiquetas, carpetas o colores** para organizar.
- [ ] **Notas favoritas/fijadas** y orden configurable (fecha, título).
- [ ] **Autoguardado** o aviso de cambios sin guardar al cambiar de nota o salir.
- [ ] **Papelera / deshacer eliminación**: hoy el borrado es definitivo.
- [ ] **Exportar / importar notas** (JSON o Markdown, cifrado) para backup.
- [ ] **Markdown o formato básico** en el contenido (negritas, listas, checkboxes).
- [ ] **PWA / modo offline** con caché local y sincronización.
- [ ] **Eliminación de cuenta** y de todos sus datos.
- [ ] **Tema automático** según `prefers-color-scheme`.
- [ ] **Adjuntos / imágenes** (cifrados igual que el texto), si se desea ampliar el alcance.

---

## 3. UX / UI

- [ ] **Manejo de errores en `NotesView`**: los handlers de guardar, eliminar y `getAll()` no tienen `try/catch`; un fallo de red deja promesas rechazadas sin feedback.
- [ ] **Estados de carga** (spinner/skeleton) mientras se descifran las notas, y mejorar el estado vacío.
- [ ] **Diseño responsive/móvil**: el layout de dos columnas de `notes-workspace` está pensado para escritorio.
- [ ] **Navegación sin recarga completa**: `Navbar` y `HomeView` usan `window.location.assign` / `pushState` manual; usar el router. El navbar tampoco se re-renderiza al cambiar de sesión.
- [ ] **Mejorar el router**:
  - Soporte de query strings, hash y rutas dinámicas.
  - Respetar Ctrl/Cmd+click, botón central y `download` en el handler global de enlaces (`src/main.js` hace `preventDefault` siempre).
  - Guardas de ruta: `/notes` y `/profile` sin sesión deberían redirigir a login en lugar de renderizar un mensaje.
- [ ] **Accesibilidad**: `aria-live` en estados, foco en diálogos, contraste, navegación por teclado, `prefers-reduced-motion`.
- [ ] **Corregir feedback tras eliminar**: `startNewNote()` borra el mensaje "Nota eliminada." inmediatamente después de mostrarlo.
- [ ] **Confirmación de contraseña y medidor de fuerza** en el registro.

---

## 4. Calidad de código y arquitectura

- [ ] **Extraer cliente HTTP común**: `request()` está duplicado en `authService.js` y `notesService.js`. Centralizar con manejo de 401 (redirigir a login) y errores de red.
- [ ] **Limpiar estado global**: `sidebarOpen` en `appState` no se usa; eliminar o implementar la sidebar.
- [ ] **Refactorizar `cryptoService`**: singleton con estado global; considerar clase/instancia inyectable para facilitar tests.
- [ ] **Tests**: unitarios de cifrado, handlers de API y router.
- [ ] **Linter y formatter**: ESLint + Prettier.
- [ ] **`.env.example`** y documentación del formato de datos.
- [ ] **Verificar codificación UTF-8** de README y archivos fuente (se observan caracteres corruptos).
- [ ] **CI**: GitHub Actions con lint, tests y build; previews automáticos.
- [ ] **Centralizar respuestas de error** del backend (mensajes consistentes, evitar detalles internos en 500).
- [ ] **Renderizado incremental de la lista de notas**: `renderList()` reconstruye toda la lista en cada cambio; considerar actualización incremental o virtualización.

---

## Orden sugerido de ataque

1. Seguridad crítica: rate limiting, hash de tokens de sesión, invalidación de sesiones al cambiar contraseña.
2. Correctitud: validaciones de entrada y fix de `unlockEncryption` legacy.
3. Experiencia: manejo de errores y estados de carga en `NotesView`, router y navegación.
4. Producto: búsqueda, etiquetas, autoguardado y papelera.
5. Infraestructura: tests, lint, CI y cabeceras de seguridad.

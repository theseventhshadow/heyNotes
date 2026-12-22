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
- [x] **Límite de sesiones activas por usuario** (máx. 10, se eliminan las más antiguas al iniciar sesión), listado de sesiones activas con cierre individual y opción "Cerrar sesión en otros dispositivos" en el perfil (`api/auth/sessions.js` con GET/DELETE y panel de sesiones en `ProfileView`).
- [x] **Corregir `unlockEncryption` con usuarios legacy sin metadata** (`src/services/authService.js`): ahora `encryption-init` exige y verifica la contraseña actual en el servidor; si falla, se limpia la clave en memoria.
- [x] **Definir política de clave en memoria**: la clave se guarda en `sessionStorage` vinculada al `userId`, con caducidad de 30 min renovada en cada cifrado/descifrado; se borra al cerrar sesión o al expirar. Si `sessionStorage` no está disponible, queda solo en memoria.
- [x] **Migración de notas legacy tolerante a fallos parciales** (`src/services/notesService.js`): usa `Promise.allSettled`; si falla la migración de una nota legacy, se muestra su contenido original sin abortar el resto.
- [x] **Enumeración de usuarios en registro** (mitigación parcial): el mensaje 409 ahora es neutral ("No se pudo crear la cuenta con esos datos. Prueba con otro nombre de usuario."), aunque el código de estado sigue delatando duplicados.

---

## 2. Funcionalidad (producto)

- [x] **Búsqueda de notas** por título, contenido y etiquetas (en cliente; filtro en `NotesView`).
- [x] **Etiquetas, carpetas o colores**: etiquetas libres (cifradas con el resto del contenido) y 6 colores de nota; se muestran en la tarjeta y se editan en el editor.
- [x] **Notas favoritas/fijadas** y orden configurable (más recientes, título A-Z, favoritas primero).
- [x] **Autoguardado** con debounce (1,2 s) para notas con título, aviso de cambios sin guardar y `beforeunload` si quedan cambios pendientes; guardado automático antes de cambiar de nota.
- [x] **Papelera con restaurar**: borrado suave (`deletedAt`), vista de papelera, restaurar y eliminar definitivamente (con confirmación).
- [ ] **Exportar / importar notas** (JSON o Markdown, cifrado) para backup.
- [ ] **Markdown o formato básico** en el contenido (negritas, listas, checkboxes).
- [ ] **PWA / modo offline** con caché local y sincronización.
- [ ] **Eliminación de cuenta** y de todos sus datos.
- [ ] **Tema automático** según `prefers-color-scheme`.
- [ ] **Adjuntos / imágenes** (cifrados igual que el texto), si se desea ampliar el alcance.

---

## 3. UX / UI

- [x] **Manejo de errores en `NotesView`**: `try/catch` en cargar, guardar y eliminar con feedback al usuario y botones deshabilitados mientras hay una operación en curso.
- [x] **Estados de carga** en `NotesView` ("Cargando notas…", "Guardando…", "Desbloqueando…") y estado vacío conservado.
- [x] **Diseño responsive/móvil**: verificado; `main.css` ya incluye media query a 720px para navbar, welcome, notas y perfil.
- [x] **Navegación sin recarga completa**: `Navbar` y `HomeView` usan el router (`navigate`); el navbar se re-renderiza en cada navegación y muestra Perfil/Cerrar sesión solo con sesión activa.
- [x] **Mejorar el router**:
  - Query strings y hash preservados al navegar; rutas dinámicas pendientes (hoy son estáticas).
  - Respetar Ctrl/Cmd/Shift/Alt+click, botón central, `target` y `download` en el handler global de enlaces.
  - Guardas de ruta: `/` redirige a `/notes` con sesión; `/notes` y `/profile` redirigen a `/` sin sesión.
- [ ] **Accesibilidad**: en progreso (`aria-live` en estados, `aria-label` en diálogo y navbar); falta auditoría de contraste, foco y `prefers-reduced-motion`.
- [x] **Corregir feedback tras eliminar**: `startNewNote({ keepFeedback: true })` conserva el mensaje "Nota eliminada.".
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

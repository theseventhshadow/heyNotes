# Mejoras propuestas para heyNotes

Listado de mejoras agrupadas por tipo, basado en una revisión del código actual (frontend, API serverless y cifrado).

---

## 1. Seguridad y correctitud

- [ ] **Rate limiting en login y registro** (`api/auth/login.js`, `api/auth/register.js`): no existe límite de intentos; vulnerable a fuerza bruta. Aplicar límite por IP y/o correo (ej. Upstash Redis o contador en MongoDB).
- [ ] **Guardar solo el hash de los tokens de sesión** (`api/_lib/auth.js`): hoy se almacenan en texto plano en la colección `sessions`. Hashear con SHA-256 antes de persistir.
- [ ] **Invalidar otras sesiones al cambiar la contraseña**: tras `action === 'password'` en `api/auth/profile.js`, eliminar las sesiones del usuario (o todas menos la actual).
- [ ] **Validación de entrada en el backend**:
  - Límites de longitud para `title` y `content` de notas.
  - Validación de formato de email.
  - Validación del formato de `encryptionSalt` y `encryptedDataKey` en registro y `encryption-init`.
  - Límites de longitud para nombre y email.
- [ ] **Protección CSRF / verificación de `Origin`** en métodos mutantes, además de `SameSite=Lax`.
- [ ] **Cabeceras de seguridad en `vercel.json`**: CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- [ ] **Recuperación de contraseña**: hoy no existe. Con cifrado E2E debe diseñarse con cuidado: clave de recuperación generada al registrarse (mostrada una vez) o advertir que el reset borra las notas.
- [ ] **Verificación del nuevo correo** al cambiar email (`action === 'details'`): notificar al correo anterior y verificar el nuevo.
- [ ] **Límite de sesiones activas por usuario** y opción "cerrar sesión en todos los dispositivos".
- [ ] **Corregir `unlockEncryption` con usuarios legacy sin metadata** (`src/services/authService.js`): si no hay `encryptedDataKey`, crea una clave nueva con cualquier contraseña escrita en la vista de desbloqueo. Debe validarse contra el servidor antes de inicializar la metadata.
- [ ] **Definir política de clave en memoria**: hoy `dataKey` vive solo en memoria y se pide la contraseña en cada recarga. Documentarlo o, alternativamente, guardar la clave en `sessionStorage` con expiración.
- [ ] **Migración de notas legacy tolerante a fallos parciales** (`src/services/notesService.js`): hoy hace un `PUT` por nota en serie; manejar errores por nota sin abortar el resto.
- [ ] **Enumeración de usuarios en registro**: `register` devuelve 409 "Ya existe una cuenta con ese correo". Evaluar si se desea suavizar.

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

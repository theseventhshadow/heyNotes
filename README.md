# heyNotes

Estructura base para una Single Page Application (SPA) con JavaScript vanilla y Vite.

La aplicación usa funciones serverless de Vercel y MongoDB Atlas para almacenar usuarios, sesiones y notas.

## Principios

- Separacion de responsabilidades por capas.
- Componentes reutilizables e independientes.
- Vistas enfocadas en composicion de UI.
- Servicios aislados para acceso a datos.
- Estado y persistencia encapsulados.
- Enrutamiento SPA sin acoplar las vistas al punto de entrada.

## Estructura

```text
src/
  components/   Componentes reutilizables de interfaz
  router/       Enrutamiento y navegacion
  services/     Acceso a datos y APIs
  state/        Estado global de la aplicacion
  styles/       Reset, variables y estilos globales
  utils/        Funciones auxiliares
  views/        Paginas o vistas de la SPA
  main.js       Composicion e inicializacion de la aplicacion
api/
  auth/         Registro, login, sesion y logout
  notes/        CRUD de notas autenticadas
  _lib/         Conexion MongoDB y sesiones
```

## Comandos

```bash
npm install
npm run dev
npm run lint
npm run format:check
npm test
npm run build
npm run preview
```

Para formatear el código con Prettier usa `npm run format`.

## MongoDB Atlas y Vercel

1. Crea un cluster gratuito en MongoDB Atlas.
2. Crea un usuario de base de datos y permite la conexión desde Vercel.
3. Copia [`.env.example`](.env.example) como referencia y configura estas variables de entorno en Vercel para `Development`, `Preview` y `Production`:

```env
MONGODB_URI=mongodb+srv://...
MONGODB_DB=heynotes
```

`MONGODB_URI` no debe añadirse al repositorio ni exponerse con variables `VITE_*`. Las contraseñas se guardan como hashes bcrypt y las sesiones se mantienen en cookies `HttpOnly`.

## Formato de datos

El cifrado es de extremo a extremo en el cliente usando Web Crypto API (`PBKDF2-SHA256` con 310 000 iteraciones para derivar la clave de envoltura y `AES-GCM` de 256 bits para cifrar tanto la clave de datos como el contenido).

### Sobres cifrados

- `encryptionSalt`: salt aleatorio de 16 bytes en Base64URL (`16–64` caracteres).
- `encryptedDataKey`: clave de datos cifrada con la clave derivada de la contraseña, con formato `<iv>.<ciphertext>` en Base64URL.
- Campos cifrados de nota (`title`, `content`, `tags`): formato `<iv>.<ciphertext>` en Base64URL (IV de 12 bytes).

### Colecciones en MongoDB

- **`users`** (índice único en `usernameLower`):
  - `username` (string, 3–30 caracteres: `A-Za-z0-9._-`)
  - `usernameLower` (string, minúsculas para unicidad)
  - `passwordHash` (string, bcrypt)
  - `theme` (`"light"` | `"dark"`)
  - `encryptionSalt` (string, Base64URL)
  - `encryptedDataKey` (string, `<iv>.<ciphertext>`)
  - `createdAt` (`Date`)
- **`sessions`** (índices en `tokenHash`, `userId + createdAt` y TTL en `expiresAt`; máx. 10 sesiones activas por usuario):
  - `tokenHash` (string, SHA-256 hex del token de cookie `heynotes_session`)
  - `userId` (`ObjectId`)
  - `createdAt` (`Date`)
  - `expiresAt` (`Date`, 7 días)
- **`notes`** (índice en `userId + updatedAt`):
  - `userId` (`ObjectId`)
  - `title` (string cifrado, máx. 2000 caracteres)
  - `content` (string cifrado, máx. 600 000 caracteres)
  - `tags` (string cifrado, máx. 2000 caracteres; etiquetas separadas por coma antes de cifrar)
  - `favorite` (`boolean`)
  - `color` (`"default"` | `"yellow"` | `"green"` | `"blue"` | `"pink"` | `"purple"`)
  - `deletedAt` (`Date | null`, borrado suave para papelera)
  - `encryptionVersion` (`1` para notas cifradas; `0` en registros legacy)
  - `createdAt`, `updatedAt` (`Date`)
- **`rate_limits`** (índice TTL en `expiresAt`):
  - `_id` (string, ej. `login:ip:<ip>`, `login:user:<usuario>`, `register:ip:<ip>`)
  - `count` (`number`)
  - `expiresAt` (`Date`)

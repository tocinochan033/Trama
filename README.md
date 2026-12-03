# Trama — Gestor de tareas Kanban

Aplicación académica de tableros Kanban personales. El repositorio está organizado en `frontend/` (React, Vite y React Router) y `backend/` (Node.js y Express). PostgreSQL se conecta desde el backend al proyecto Supabase **IMC**; Supabase Auth no se utiliza.

## Requisitos

- Node.js 20 o posterior y npm.
- Acceso a la cadena de conexión PostgreSQL del proyecto Supabase **IMC** para activar la conexión de base de datos.

## Desarrollo local

1. Instala las dependencias desde la raíz:

   ```bash
   npm install
   ```

2. Copia `.env.example` a `.env`. En Supabase **IMC**, abre **Connect → Session pooler** y copia el URI completo a `DATABASE_URL` (sustituye `[YOUR-DATABASE-PASSWORD]`). Descarga el certificado CA del proyecto en **Project Settings → Database → SSL Configuration** y guárdalo como `prod-ca-2021.crt` en la raíz del proyecto. `DATABASE_CA_CERT_PATH` ya apunta a esa ruta. El backend verifica el certificado TLS; no desactives esa verificación.
3. Configura `JWT_SECRET` con 64 bytes aleatorios codificados en hexadecimal. Puedes generarlo con:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
   ```

   No compartas esos valores ni los subas al repositorio.
4. Inicia frontend y backend:

   ```bash
   npm run dev
   ```

5. Abre la URL que indique Vite (puede usar `5174` si `5173` está ocupado). El backend escucha en <http://localhost:3001>; `GET /health` informa el estado del proceso y si `DATABASE_URL` está configurada.

La conexión a PostgreSQL exige SSL, valida el certificado CA y el backend rechaza cualquier cadena que no identifique al proyecto **IMC**. El archivo `.env.example` contiene nombres de variables y rutas de ejemplo, nunca credenciales. `VITE_API_URL` apunta al backend local.

## Sprints 0, 1, 2, 3 y 4

Se incluyen las pantallas base de Figma. Sprint 1 implementa registro/login, bcrypt costo 12, JWT HS256 de dos horas, revocación al cerrar sesión y bloqueo tras cinco intentos fallidos en 15 minutos. Sprint 2 implementa creación/listado de tableros, sus tres columnas por defecto, lectura del tablero en una consulta y creación persistente de tareas.

Sprint 3 añade movimientos y reordenamiento persistentes de tareas, edición/eliminación con confirmación, prioridad/fecha límite con señal visual de vencimiento y renombrado/eliminación de tableros. La columna `due_date` ya estaba presente en el esquema de Sprint 2; no se necesitó una migración adicional.

Sprint 4 implementa búsqueda por título y filtros combinables de prioridad/estado, con mensaje sin resultados. Las columnas conservan scroll horizontal en móvil; se comprobó el layout a 360 px y 1280 px sin overflow de página.

Las migraciones versionadas se aplicaron únicamente al esquema `kanba` del proyecto Supabase **IMC**, ref `abovuzgrbbxhzuclpjyb`, región `us-east-1`; RLS está habilitado sin políticas en sus tablas. Los datos y tablas preexistentes en `public` no se modificaron.

Ejecuta `npm test` para las pruebas unitarias de backend y filtros del frontend.

Endpoints: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `GET/POST /api/boards`, `GET/PATCH/DELETE /api/boards/:boardId`, `POST /api/boards/:boardId/tasks`, `PATCH/DELETE /api/tasks/:taskId` y `PATCH /api/tasks/:taskId/move`.

## Despliegue

- **Frontend (Vercel):** raíz del proyecto `frontend`. En producción, deja `VITE_API_URL` sin configurar para que el navegador use el proxy Edge del mismo origen.
- **Vercel Edge Function:** la función compartida `frontend/api/index.js` recibe rutas `/api/*` mediante las reescrituras de `frontend/vercel.json`. Configurar `BACKEND_URL` con el origen HTTPS del backend de Render (sin rutas) y `JWT_SECRET` con el mismo secreto aleatorio configurado en Render. Son variables del entorno de función, nunca `VITE_*`. La función valida JWT HS256 antes de reenviar rutas protegidas, limita login a 20 solicitudes por IP y ventana de 15 minutos por instancia, y cachea lecturas de tableros durante 5 segundos por usuario y token. Revalida el token con el backend en cada respuesta cacheada para respetar cierres de sesión; las mutaciones invalidan la caché local de la instancia. La limitación y caché en memoria son best-effort por instancia de Edge, mientras que el bloqueo de cuenta en PostgreSQL sigue siendo el control persistente.
- **Backend (Render):** raíz del proyecto `backend`; configurar `NODE_ENV=production`, `PORT`, `FRONTEND_URL`, `DATABASE_URL` y `JWT_SECRET` en el panel de Render. Usa la cadena SSL de PostgreSQL del proyecto **IMC**. Mantén `FRONTEND_URL` limitado al dominio exacto de Vercel.
- No guardar secretos en el repositorio ni en variables `VITE_*`.

# Sistema de gestión de trámites

Monorepo de una sola entidad con portal público Astro y administración Astro en aplicaciones separadas, app móvil Expo y API REST NestJS. La API centraliza autenticación y permisos; PostgreSQL conserva usuarios, roles y permisos sin partición multi-tenant.

### Inicio rápido

1. Instala Bun 1.4 o posterior y PostgreSQL 13 o posterior.
2. Copia `.env.example` a `.env`; configura `DATABASE_URL`, un `JWT_SECRET` aleatorio de al menos 32 caracteres y una contraseña inicial de 12 caracteres o más.
3. En Windows, instala con el backend de copia de Bun para evitar un fallo conocido de enlaces en workspaces; en otros sistemas, `bun install` también es válido. Luego prepara la identidad:

   ```powershell
   bun install --backend copyfile --linker hoisted
   bun run db:migrate
   bun run db:seed
   ```

4. En terminales separadas, ejecuta `bun run dev:api`, `bun run dev:web`, `bun run dev:admin` y `bun run dev:mobile`.
5. Comprueba la API en `http://localhost:3001/health`; el portal público está en `http://localhost:4321` y la administración en `http://localhost:4322`.

La base de datos debe estar disponible antes de migrar o iniciar la API. El proyecto no incluye credenciales por defecto ni requiere Docker. Metro está configurado para usar la copia completa de React Native en el workspace raíz, necesaria con el enlace de paquetes de Bun en Windows. Para usar la app en un dispositivo físico, configura `EXPO_PUBLIC_API_URL` con la dirección IP local del equipo que ejecuta la API.

### Pruebas

`bun run test` ejecuta las pruebas unitarias. `bun run test:integration` compila el API y recorre por HTTP el inicio de sesión y la creación de roles contra PostgreSQL. Usa `TEST_DATABASE_URL` si está configurada o, en su defecto, `DATABASE_URL`; solo acepta una base local, aplica migraciones pendientes y elimina los usuarios y roles temporales al terminar. Es recomendable apuntar `TEST_DATABASE_URL` a una base de pruebas desechable.

En PowerShell, configura `TEST_DATABASE_URL` antes de lanzar la integración:

```powershell
$env:TEST_DATABASE_URL = 'postgresql://usuario:contraseña@localhost:5432/tramites_test'
bun run test:integration
```

La bandeja funciona sin correo configurado. Para enviar mensajes, completa `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` y `MAIL_FROM` en `.env`; los fallos se reintentan y no eliminan la notificación de la bandeja.

### Aplicaciones

| Ruta | Tecnología | Responsabilidad |
| --- | --- | --- |
| `apps/api` | NestJS, TypeORM, PostgreSQL | API REST, identidad, expedientes, flujos, documentos y avisos |
| `apps/web` | Astro | Portal público de solicitantes: registro, inicio y seguimiento de trámites |
| `apps/admin` | Astro | Sistema interno independiente: expedientes, usuarios, roles, flujos e informes |
| `apps/mobile` | React Native, Expo | Trámites y bandeja de avisos para solicitantes y personal |

El portal público y la administración son aplicaciones Astro separadas y consumen la misma API REST. La consola interna se abre en `http://localhost:4322`; desde allí se administran expedientes, usuarios, roles personalizados y sus permisos, versiones de flujos e informes. El registro público crea solo cuentas de solicitante; el personal se crea desde la administración.

El usuario inicial configurado durante `bun run db:seed` recibe permisos de administrador y el flujo de ejemplo `general`.

### Seguridad inicial

- `POST /auth/register` crea únicamente cuentas de solicitante; `POST /auth/login` emite un JWT con duración de 15 minutos; `GET /auth/me` requiere un token válido.
- Las rutas están protegidas por defecto; `@Public()` marca explícitamente las excepciones.
- Los permisos se evalúan en el backend. La interfaz por rol solo organiza la navegación y no sustituye la autorización de la API.
- Los solicitantes solo pueden leer recursos propios; el personal requiere el permiso correspondiente. Las contraseñas se almacenan con bcrypt.
- Las contraseñas JWT y de administrador inicial se configuran localmente; no se guardan en el repositorio.
- Los archivos se guardan fuera del contenido público en `var/documents/`; `DOCUMENT_STORAGE_PATH` permite elegir otra ubicación local.
- Las preferencias de correo son por usuario y están activadas inicialmente; desactivarlas no oculta ni elimina avisos de la bandeja.

Astro y Expo comparten la misma API. Se añadirán islas interactivas de Vue, Svelte o React en Astro únicamente cuando una pantalla lo necesite.
# OH FLEET

Sistema de gestión y trazabilidad de vehículos de OH Casas Modulares.
Es una PWA hecha con React y Vite, con Supabase para el inicio de sesión, la base de datos y los documentos.

- **`/`**: la app del trabajador, que se instala en el móvil. Sirve para entrar, registrar la salida y registrar la devolución.
- **`/admin`**: el panel de administración, solo para el rol `admin`.

## Puesta en marcha (unos 30 minutos)

### 1. Proyecto de Supabase
1. Crea el proyecto en supabase.com y elige la región **EU (Frankfurt o París)**, por el RGPD.
2. En **SQL Editor**, pega y ejecuta entero `supabase/migrations/001_oh_fleet.sql`.
3. En **Authentication › Providers › Email**:
   - Desactiva **Allow new users to sign up**. Así solo el admin puede crear usuarios.
   - Deja **Confirm email** como quieras. Los usuarios se crean ya confirmados.
4. En **Authentication › Policies** (o *Password settings*), deja la longitud mínima en **6**, que es lo que mide el PIN.

### 1b. Mejoras (fotos, mapa, caducidades, repostajes, auditoría)
Ejecuta también `supabase/migrations/002_mejoras.sql` en el SQL Editor, **después** del 001.

### 1c. Registro diario (versión actual, sin app para trabajadores)
Ejecuta también `supabase/migrations/003_registro_diario.sql`, **después** del 002.

Desde ese momento OH FLEET es un **panel solo para administración**:
- **Registro del día:** llamas a cada encargado al final de la jornada y apuntas quién fue, en qué vehículo, quién conducía, a qué horas, dónde estuvieron y qué hicieron.
- **Consulta por día:** mapa con la ruta aproximada de cada equipo y vehículo, y el buscador de "¿Quién llevaba el vehículo?".
- **Historial:** filtros por fechas, encargado, persona, vehículo u obra, con exportación a Excel.
- **Personal y obras:** las listas de encargados, trabajadores y obras habituales (con su ubicación).
- **Administradores:** las personas que pueden entrar, con su correo y su PIN (elegido o generado).
- **Multas:** cada multa se asigna sola al conductor que figura en el registro de ese día y hora.

Los sitios se sitúan con la búsqueda de direcciones de OpenStreetMap (Nominatim) o haciendo clic en el mapa.

### 1d. Permisos y equipos
Ejecuta también `004_permisos.sql` (permisos de tablas en los proyectos nuevos de Supabase) y `005_equipos.sql` (cada trabajador asignado a su encargado).

### 1e. Parte del día por enlace (encargados)
Ejecuta `006_partes.sql`.
- En **Personal y obras**, en cada encargado, pulsa **Crear enlace del parte**. Copia el enlace o envíalo por WhatsApp.
- El encargado lo abre en el móvil, sin usuario ni PIN, y rellena el parte. Puede enviarlo o corregirlo durante 7 días, mientras no esté revisado.
- En el panel, el parte aparece como **por revisar**: en el calendario, con un punto hueco; en el registro del día, con un aviso. Al pulsar guardar queda revisado.
- El enlace es la credencial: si se pierde o se comparte, pulsa **Crear uno nuevo** y el anterior deja de funcionar.

### 2. Tu usuario administrador
1. Ve a **Authentication › Users › Add user**, pon tu correo y una contraseña, y marca *Auto confirm*.
2. En el SQL Editor, ejecuta esto con el UUID del usuario que acabas de crear:
   ```sql
   insert into public.profiles (id, nombre, usuario, rol)
   values ('UUID-DEL-USUARIO', 'Ainhoa López', 'tu@correo.com', 'admin');
   ```
3. Añade los vehículos desde el panel (**Vehículos**) o con el `insert` que hay comentado al final del SQL.

### 3. Función de alta de trabajadores
```bash
npm i -g supabase            # o: brew install supabase/tap/supabase
supabase login
supabase link --project-ref TU_PROJECT_REF
supabase functions deploy admin-users
```
La función usa `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`, que Supabase ya inyecta. No hay que configurar nada más.
La *service role key* **nunca** va en el frontend.

### 3b. Avisos por correo (multas sin identificar e incidencias nuevas)
1. Crea una cuenta gratis en **resend.com** y saca una **API key**.
   - Si verificas el dominio `ohcasasmodulares.com` en Resend, podrás enviar desde `avisos@ohcasasmodulares.com` a quien quieras.
   - Sin verificar, solo puedes enviar al correo con el que te registraste en Resend, usando el remitente `onboarding@resend.dev`.
2. Despliega la función:
   ```bash
   npx supabase functions deploy notificar --no-verify-jwt --use-api
   ```
3. Configura los secretos en **Edge Functions › Secrets**, o así:
   ```bash
   npx supabase secrets set RESEND_API_KEY=re_xxx AVISOS_EMAIL=admin@ohcasasmodulares.com,tu@correo.com \
     AVISOS_FROM="OH FLEET <avisos@ohcasasmodulares.com>" WEBHOOK_SECRET=una-cadena-larga-aleatoria \
     APP_URL=https://tu-app.vercel.app
   ```
4. En **Database › Webhooks › Create a new hook**, crea dos webhooks:
   - **Tabla:** `multas` (evento **Insert**) en uno, y `registros` (eventos **Insert** y **Update**) en el otro. Con el registro diario, las incidencias se avisan desde `registros`.
   - **Tipo:** HTTP Request, **POST**, a la URL `https://TU_PROJECT_REF.supabase.co/functions/v1/notificar`.
   - **Cabecera HTTP:** `x-webhook-secret` = el mismo `WEBHOOK_SECRET`.

### 4. Frontend
```bash
cp .env.example .env          # rellena VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm install
npm run dev                   # http://localhost:5173  ·  panel: /admin
npm run build                 # genera dist/
```

### 5. Publicarla
Para instalarla en el móvil necesita **HTTPS**. Hay dos opciones:
- **Vercel o Netlify (recomendado):** conectas el repositorio, pones las dos variables `VITE_…` y listo. Añade una regla de *rewrite*: todo a `/index.html`.
- **Hostinger:** sube el contenido de `dist/` a un subdominio (por ejemplo `flota.ohcasasmodulares.com`). Como es estático, no consume casi nada. Añade un `.htaccess` con el *rewrite* a `index.html` para que `/admin` funcione.

Cuando esté publicada, cada trabajador abre el enlace en su móvil y pulsa *Añadir a pantalla de inicio* (en Android, Chrome; en iPhone, Safari).

## Cómo funciona el acceso
1. El admin da de alta al trabajador en **Trabajadores** y el sistema genera un **PIN de 6 cifras**, que se muestra una sola vez.
2. El trabajador entra **una vez** con su correo o teléfono y el PIN. La sesión se queda iniciada en su móvil.
3. **Nuevo PIN** o **Cerrar sesión**: la app le echa la próxima vez que la abra.
4. **Dar de baja**: queda bloqueado, pero su historial se conserva.

Los usuarios que entran con teléfono se guardan internamente como `teléfono@movil.ohfleet.local`. Si Supabase rechazara ese dominio, cambia `DOMINIO_TELEFONO` en `src/lib/usuario.js` **y** en `supabase/functions/admin-users/index.ts`.

## Reglas que garantiza la base de datos
- Un trabajador no puede tener dos desplazamientos abiertos a la vez.
- Dos trabajadores no pueden tener el mismo vehículo a la vez. Lo impide una restricción `EXCLUDE` sobre los rangos de tiempo, que vale también para el historial.
- El kilometraje final no puede ser menor que el inicial. Los kilómetros recorridos se calculan solos.
- Al registrar una multa, se asigna sola al conductor que tenía el vehículo a esa hora.
- Los trabajadores solo ven sus propios desplazamientos (RLS). Tampoco ven quién lleva cada coche, solo si está libre.
- Los documentos de las multas van en un bucket **privado** y se abren con enlaces firmados de 5 minutos.

## Alertas automáticas (panel)
- Un vehículo lleva más de 10 h fuera. Se puede cambiar con `alertas(p_horas_max)`.
- Una devolución lleva sin registrarse desde otro día.
- Hay incidencias pendientes de revisar.
- Hay multas sin identificar.

## Ubicación y mapa
- Al registrar la salida, el trabajador elige si comparte la ubicación (`compartir_ubicacion`).
- Si la comparte, la app envía su posición **solo mientras el desplazamiento está abierto y la app está abierta**: cada 3 minutos y cada vez que vuelve a abrirla. Como máximo se guarda una posición cada 90 segundos.
- Al registrar la devolución, deja de enviarse.
- Es una PWA, así que con la app cerrada o el móvil bloqueado el navegador no envía nada. En el mapa ese vehículo aparece en **gris**, con su última posición.
- Para tener seguimiento real en segundo plano hacen falta localizadores GPS en los coches (fase 2).
- Las posiciones antiguas se borran con `select purgar_ubicaciones(90);`, que elimina las de más de 90 días. Se puede programar con `pg_cron`.

## Protección de datos
- La ubicación solo se guarda **durante un desplazamiento abierto** y si el trabajador lo acepta al salir. Fuera de eso no se registra nada.
- Las fotos van en un bucket **privado**. Cada trabajador solo puede subir a su carpeta y ver lo suyo; administración lo ve todo.
- Antes de usarla hay que **informar por escrito** a los trabajadores de qué se registra, con qué finalidad (control de la flota e identificación de multas) y durante cuánto tiempo. Conviene revisarlo con la persona responsable de protección de datos.

## Seguridad: notas
- PIN de 6 cifras: Supabase Auth limita los intentos de inicio de sesión por IP. Si en el futuro hace falta más, se puede activar CAPTCHA en Auth.
- `xlsx` (SheetJS 0.18.5) solo se usa para **escribir** Excel. Sus avisos conocidos afectan a la lectura de archivos no fiables, que aquí no se hace.

## Registro de cambios
Todas las altas, cambios y borrados en vehículos, desplazamientos, multas, incidencias, trabajadores, caducidades y repostajes se guardan en la tabla `auditoria`, con quién lo hizo, cuándo, y los datos de antes y de después.
Solo administración puede leerla, y nadie puede modificarla desde la app.

## Fase 2
- Integración con Odoo: empleados y vehículos de flota (`fleet.vehicle`), y multas y repostajes como gastos.
- Localizadores GPS en los vehículos, para tener seguimiento real en segundo plano.

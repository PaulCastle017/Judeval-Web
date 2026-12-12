# JUDEVAL · App de entrenadores

Aplicación web privada para el equipo técnico de la Escuela Deportiva JUDEVAL (**fútbol sala ⚽ y voley 🏐**).
Basada en la guía «Acompañar, unir y hacer equipo»:

- **Deporte activo**: tras iniciar sesión se elige deporte y toda la app muestra solo sus datos. Se cambia desde la pastilla del menú, «Más» o «Mi perfil».
- **Concordancia de género**: fútbol sala en masculino (jugadores, lesionado, convocados…) y voley en femenino (jugadoras, lesionada, convocadas…).
  Todas las palabras con género salen de `src/i18n/gender.ts`; un test impide escribirlas a mano en las pantallas. En voley no se muestra el campo «Posición».
- **Inicio**: recordatorio de la **encuesta de asistencia por WhatsApp** (martes y domingo desde las 08:00, hora de Madrid; una fila por categoría,
  se marca como enviada para todo el equipo técnico y se rearma cada turno), entrenamientos programados, **📅 próximos eventos** del calendario (14 días),
  **🔔 seguimientos pendientes** con su **responsable** (un entrenador o «Todos») y el filtro «🙋 Los míos», **🩹 lesionados** del deporte activo
  y **⏳ objetivos pendientes** (compromisos del deporte y de toda la escuela; cada uno lleva a su ficha en Compromisos).
- **Seguimientos**: al crear una nota con seguimiento se elige el responsable (por defecto, quien la crea; o «Todos» si se acompaña entre
  todo el equipo técnico). Lo pueden cambiar el autor, el responsable actual (cualquiera si es de «Todos») o un admin.
- **Jugadores**: ficha por categoría con disponibilidad, consideraciones físicas, asistencia, revisiones en las que se le menciona y cronología de notas
  (observaciones, conversaciones individuales, reconocimientos e incidencias) con seguimientos pendientes.
  **🪪 DNI/NIE opcional** (con letra de control) e **imagen del documento** opcional, marcados como dato sensible: para guardarlos hay que
  marcar la autorización de la familia/tutor (queda quién y cuándo). El DNI se muestra oculto («•••••678Z») y la imagen se guarda en un
  **bucket privado de Supabase Storage**: solo se ve con enlaces temporales de 60 s. Se pueden borrar por separado.
- **Entrenamientos**: pestañas Próximos / Anteriores / **Biblioteca de ejercicios**. Cada sesión tiene fecha, hora, duración, categoría, notas y ejercicios;
  al añadir un ejercicio se elige de la biblioteca (con miniatura del vídeo), se crea uno nuevo o se añade uno rápido. Cada ejercicio lleva sus minutos,
  notas y orden, y una barra de tiempo muestra el reparto. Sobre esa misma sesión se pasa lista.
- **Biblioteca de ejercicios** (compartida por deporte): **cualquier enlace https://** (YouTube e Instagram con su vista propia; el resto,
  p. ej. Gemini, como tarjeta 🔗 con el dominio que se abre en una pestaña nueva, sin incrustar páginas ajenas), o explicación escrita, con etiquetas (calentamiento, técnica,
  táctica, físico, juego reducido, vuelta a la calma). Los vídeos de YouTube se ven dentro de la app solo al pulsar (`youtube-nocookie`).
  Editar o borrar un ejercicio no altera los entrenamientos ya preparados (guardan una copia).
- **Partidos**: calendario (rival, lugar, local/visitante, competición), convocatoria, **alineación sobre el campo** (fútbol sala: portero, cierre,
  alas y pívot; voley: **una rotación P1–P6 por cada uno de los 3 primeros sets**, con «Copiar del set anterior»; se coloca tocando o arrastrando), asistencia de los convocados y resultado según el deporte
  (fútbol sala: marcador; voley: puntos de cada set, al mejor de 5). Cuentan en el historial y en la ficha.
- **Asistencia**: pasar lista desde el móvil (presente, ausente, justificado o lesionado), pregunta de cierre e historial con porcentajes.
- **Revisiones**: texto libre con lo que se ha visto o se quiere resaltar, con jugadores etiquetados opcionalmente.
  Pueden ir **vinculadas a un entrenamiento o a un partido** (una por evento): muestran el chip del evento, toman su fecha y proponen
  a los presentes (o convocados) como sugerencias para etiquetar con un toque.
- **Finalizar**: «✅ Finalizar entrenamiento» (en Pasar lista o en la ficha) y «🏁 Finalizar partido» (en Día de partido) marcan el evento como
  «Finalizado ✓» y ofrecen «Añadir revisión ahora / Más tarde». **Bloqueo suave**: lista, convocatoria, alineación y resultado quedan en solo
  lectura hasta pulsar «Reabrir para editar». No se puede pasar lista ni finalizar antes del día del evento. Los finalizados de los últimos
  7 días sin revisión aparecen en Inicio en «📝 Pendientes de revisión».
- **Estados**: partidos *Programado · Pendiente de cerrar · Jugado · Finalizado* y entrenamientos *Programado · Pendiente de lista ·
  Lista pasada · Finalizado*, iguales en listados, fichas, Inicio y calendario. Lo ya jugado o finalizado pasa a «Jugados» / «Anteriores»
  (con «Ver más» para lo antiguo).
- **Integridad**: solo se convoca a jugadores de la categoría del partido; con convocatoria no se cambia la categoría del partido, y con
  lista pasada no se cambia la del entrenamiento (lo garantiza la base de datos). «Día de partido» guarda asistencia y resultado en una
  sola operación.
- **📅 Calendario** (compartido por los dos deportes; el deporte activo no filtra): vista Mes (en el móvil, puntos por día y agenda del día
  al tocarlo) y vista Agenda, con filtros por tipo y deporte. Los **partidos salen solos** (se leen de su tabla, no se copian); las
  **reuniones** y **otros eventos** se crean desde el propio calendario, con deporte o «Club». Cualquiera del staff crea y edita;
  borra quien lo creó o un admin.
- **🗂️ Reuniones de la Estructura**: actas con título, fecha, **índice de puntos** (cada uno con su texto, ordenables) y resumen/acuerdos.
  Todo el staff las ve y las edita (queda quién editó por última vez); borra el autor o un admin. Desde una reunión del calendario,
  «📝 Redactar acta» la crea ya vinculada; un acta sin evento también aparece en el calendario en su fecha.
- **Creación pensada para el móvil** (pantallas de menos de 640 px): el entrenamiento nuevo es un asistente de 3 pasos
  (¿Cuándo? → Ejercicios → Resumen, con borrador que sobrevive a una recarga), el partido nuevo uno de 2 pasos (Rival y cuándo → ¿Dónde?,
  con rivales y lugares recientes) y el ejercicio una hoja a pantalla completa con «Vídeo / Texto» y «Pegar enlace». Categoría, fecha y
  horas se proponen solas (categoría habitual del entrenador, próximo día de entreno, próximo sábado). En escritorio y al editar, todo
  sigue en una sola pantalla. Botones y campos de al menos 44 px y letra de 16 px en los campos (sin zoom en iOS).
- **Compromisos**: «Nuestro estilo Judeval», con estado (Objetivo Cumplido, Pendiente o No Conseguido) y filtros. Ámbitos: **🏫 Toda la escuela**
  (se ve y se actualiza igual desde fútbol sala y voley), todo el deporte o una categoría. **Responsables**: uno o varios entrenadores, o
  «Todos»; se ven en Inicio («⏳ Objetivos pendientes», con «🙋 Los míos»).
- **📌 Asignaciones**: en Mi perfil, los seguimientos y objetivos de los que eres responsable (de los dos deportes) y, aparte, lo pendiente
  para todo el equipo. Pulsando el nombre de cualquier responsable se abre su vista (`/equipo/:id`), visible para todo el staff.
- **Guía rápida**: resumen de la guía.
- **Administración**: altas y bajas de entrenadores, roles, contraseñas y categorías.

Todo funciona con planes **gratuitos**: Supabase Free, Vercel Hobby y GitHub. No hace falta tarjeta.

---

## Arquitectura

```
Navegador (móvil / PC)
   │ HTTPS
   ▼
Vercel Hobby ── web estática (React + Vite + TypeScript)
   │ supabase-js con la clave PÚBLICA (anon/publishable)
   ▼
Supabase Free
   ├─ Auth: email + contraseña (registro público desactivado)
   ├─ PostgreSQL con Row Level Security en todas las tablas
   └─ Edge Function admin-users: gestión de cuentas (usa service_role SOLO en el servidor)
```

- No hay servidor propio: la web habla directamente con Postgres, y las **políticas RLS** deciden qué puede hacer cada usuario.
- Solo el *staff activo* puede ver o tocar datos. Los anónimos y las cuentas desactivadas no ven nada.
- Los entrenadores pueden leer y escribir jugadores, notas, asistencia, revisiones y compromisos.
- Solo el autor de una nota, o un admin, puede editarla o borrarla.
- Solo un admin puede borrar jugadores, gestionar categorías y gestionar cuentas.
- Nadie puede cambiarse su propio rol, porque los permisos de columna lo impiden.
- Las cuentas las crea un administrador desde la app con una contraseña temporal. No se usan invitaciones por email porque el correo integrado del plan gratuito de Supabase solo envía a miembros del proyecto.

```
src/
  auth/         sesión, perfil y guards (RequireAuth / RequireAdmin)
  components/   layout y componentes comunes (errores, carga, campos…)
  features/     una carpeta por sección: dashboard, players, attendance, reviews, commitments, guide, admin, profile
  lib/          cliente Supabase, validación (zod), errores, formatos y consultas comunes
  styles/       tokens.css (colores, tipografía, espacios, radios, sombras) · base.css · components.css · screens.css
  types/        tipos generados desde la base de datos
supabase/
  migrations/   esquema + seguridad (RLS)
  functions/    Edge Function admin-users
  tests/        tests de permisos (pgTAP)
  seed.sql      categorías y compromisos (sin datos personales)
  private/      seed con los jugadores reales: EXCLUIDO DE GIT
scripts/
  smoke-test.mjs  prueba end-to-end contra el Supabase local
```

### Interfaz: reglas para no romper el móvil
- **Colores, tamaños, radios y sombras solo desde `src/styles/tokens.css`** (`var(--brand)`, `var(--fs-sm)`, `var(--r-md)`…). No se escriben colores ni tamaños sueltos en las demás hojas.
- **Dos puntos de corte**: `640 px` (móvil / resto) y `1080 px` (menú inferior / barra superior). Mobile-first.
- **Táctil**: en el móvil todo lo que se toca mide al menos 44 px de alto y los campos usan letra de 16 px (iOS no hace zoom).
- **Sin scroll horizontal**: los botones parten su texto en varias líneas; las filas de filtros y las pestañas se desplazan dentro de sí mismas.
- Los efectos al pasar el ratón van dentro de `@media (hover: hover)` (en táctil se quedaban «pegados»).
- Componentes comunes en `src/components/ui.tsx` (`ConfirmButton` con pregunta, `EmptyState` con icono y acción…) e iconos SVG en `src/components/icons.tsx`.
- Los errores de formulario se borran al corregir el campo con `useFieldErrors` (`src/lib/useFieldErrors.ts`).

---

## Seguridad y privacidad (léelo)

- **Nunca** subas a GitHub ni pongas en Vercel la clave `service_role` / `secret`, la contraseña de la base de datos ni tokens personales.
- En la web solo van `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Ambas son públicas por diseño.
- `.gitignore` excluye `.env*` (salvo `.env.example`), `analisis_jugadores.txt`, el PDF de la guía y `supabase/private/`. **Antes del primer commit comprueba `git status`** (ver más abajo).
- La app guarda **datos personales de menores**, algunos de salud. Recomendaciones:
  - El club es el responsable del tratamiento. Conviene que la dirección conozca qué se guarda y que las familias estén informadas según los protocolos de JUDEVAL.
  - Crea cuentas solo para quien las necesite y **desactívalas** cuando alguien deje el club (Admin → Desactivar).
  - Sigue la propia guía: describir conductas, no etiquetas, y no anotar diagnósticos no confirmados. Las observaciones iniciales se importaron tal cual del TXT; revisadlas y editadlas desde la ficha de cada jugador.
  - Crea el proyecto de Supabase en una **región de la UE**.

---

## 1. Desarrollo local

Necesitas **Node.js 20+** y **Docker Desktop** (para el Supabase local).

```bash
npm install
npm run db:start            # arranca Supabase en Docker; aplica migraciones y seeds
npx supabase status         # muestra la URL y las claves LOCALES
```

Crea `.env.local` (no se sube a Git) a partir de `.env.example` con los valores locales `API_URL` y `ANON_KEY`:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<ANON_KEY de supabase status>
```

Crea tu usuario administrador local:

1. Abre Supabase Studio en http://127.0.0.1:54323 → Authentication → Users → **Add user → Create new user**, con email, contraseña y «Auto Confirm User».
2. En Studio → SQL Editor, ejecuta:

   ```sql
   update public.profiles set role = 'admin', active = true, full_name = 'Tu Nombre'
   where email = 'tu@email.com';
   ```

3. Arranca la web con `npm run dev` y abre http://localhost:5173.

Comandos útiles:

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Web en modo desarrollo |
| `npm run build` | Comprueba tipos y genera `dist/` |
| `npm run lint` / `npm run typecheck` / `npm test` | ESLint / TypeScript / tests unitarios de validación |
| `npm run db:reset` | Recrea la BD local desde cero (migraciones + seeds) |
| `npm run db:test` | Tests de permisos RLS (pgTAP) |
| `npm run smoke` | Prueba end-to-end de API, permisos y Edge Function (solo local) |
| `npm run db:types` | Regenera `src/types/database.ts` tras cambiar el esquema |
| `npm run db:stop` | Para el Supabase local |

---

## 2. Supabase en la nube (plan Free)

1. Crea una cuenta en https://supabase.com (puedes entrar con GitHub). Pulsa **New project**:
   - Nombre: `judeval`. Plan: **Free**.
   - **Region**: Central EU (Frankfurt) o West EU (Paris).
   - **Database password**: genera una fuerte y guárdala en un gestor de contraseñas. No la pongas en ningún archivo del proyecto.
2. **Authentication → Sign In / Providers**:
   - Desactiva **«Allow new users to sign up»**. Así nadie puede registrarse por su cuenta.
   - Deja activado el proveedor **Email**.
   - Si aparece la opción, exige contraseñas de 8 caracteres como mínimo, con letras y números.
3. **Aplicar las migraciones** (crea las tablas y la seguridad). Desde la carpeta del proyecto:

   ```bash
   npx supabase login                               # abre el navegador para autorizar el CLI
   npx supabase link --project-ref <REF>            # <REF> = el id de la URL del proyecto; pide la contraseña de la BD
   npx supabase db push --linked                    # aplica supabase/migrations/* en la nube (--linked es obligatorio: ver nota)
   ```

   Alternativa sin CLI: en **SQL Editor**, pega y ejecuta en orden el contenido de
   `supabase/migrations/20261029120000_schema.sql` y después el de `20261029120100_security.sql`.
4. **Datos iniciales**: en **SQL Editor**, ejecuta primero `supabase/seed.sql` (categorías y compromisos) y después
   `supabase/private/seed_players.sql` (los 24 jugadores con sus observaciones). El segundo solo inserta si la tabla está vacía.
5. **Desplegar la Edge Function** de gestión de usuarios:

   ```bash
   npx supabase functions deploy admin-users --no-verify-jwt
   ```

   `--no-verify-jwt` es intencionado: la función verifica la sesión por sí misma y además comprueba que quien llama es un admin activo. `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` las inyecta Supabase automáticamente, así que no tienes que configurar secretos.
6. **Primer administrador**:
   1. En **Authentication → Users → Add user → Create new user**, pon tu email y una contraseña y marca «Auto Confirm User».
   2. En **SQL Editor**, ejecuta:

      ```sql
      update public.profiles set role = 'admin', active = true, full_name = 'Tu Nombre'
      where email = 'tu@email.com';
      ```

7. **Claves para la web**: en **Project Settings → API Keys**, copia la **Project URL** y la clave **anon public**
   (o la *publishable key* `sb_publishable_…`). **No copies la `service_role` ni la `secret`.**

---

## 3. Git y GitHub

`git init` ya está hecho en la carpeta.

1. Crea una cuenta en https://github.com y un repositorio **privado** vacío (sin README), por ejemplo `judeval-entrenadores`.
2. En la carpeta del proyecto:

   ```bash
   git add .
   git status
   ```

   **Comprueba que en la lista NO aparecen** `.env.local`, `analisis_jugadores.txt`, `Guia_JUDEVAL_…pdf` ni nada dentro de `supabase/private/`. Si aparece alguno, para y revisa `.gitignore`.
3. Haz el primer commit y súbelo:

   ```bash
   git commit -m "App de entrenadores JUDEVAL"
   git remote add origin https://github.com/TU_USUARIO/judeval-entrenadores.git
   git push -u origin main
   ```

   La primera vez Git te pedirá iniciar sesión en GitHub desde el navegador.

---

## 4. Vercel (plan Hobby)

1. Crea una cuenta en https://vercel.com con **Continue with GitHub** y elige el plan **Hobby**, que es gratuito. No actives la prueba de Pro.
2. Pulsa **Add New → Project** y luego **Import** en el repositorio `judeval-entrenadores`. Vercel detecta Vite solo; `vercel.json` ya define el build, las rutas de la SPA y las cabeceras de seguridad.
3. En **Environment Variables**, añade las dos variables con los valores del paso 2.7:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Pulsa **Deploy**. Obtendrás una URL del tipo `https://judeval-entrenadores.vercel.app`.
5. En Supabase, entra en **Authentication → URL Configuration** y pon esa URL en **Site URL**.
6. Entra con tu usuario admin, ve a **Admin → + Nuevo entrenador** y crea las cuentas. Comunica cada contraseña temporal en persona o por un canal privado; cada entrenador debe cambiarla en **Mi perfil**.

Cada `git push` a `main` vuelve a desplegar la web automáticamente.

> Vercel Hobby está pensado para uso personal y no comercial. Para una herramienta interna sin ánimo de lucro es lo
> habitual; si el club lo necesitara en el futuro, Cloudflare Pages también es gratuito y admite uso comercial.

---

## 5. Mantenimiento

- **Pausa por inactividad**: el plan Free pausa el proyecto tras 7 días sin uso. Si la web deja de cargar datos, entra en el panel de Supabase y pulsa **Restore project**.
- **Copias de seguridad**: el plan Free no incluye backups descargables. Haz uno de vez en cuando (por ejemplo, cada mes):

  ```bash
  npx supabase db dump --linked --data-only -f backups/datos-AAAA-MM-DD.sql
  ```

  La carpeta `backups/` está excluida de Git. Guarda el archivo en un sitio seguro, porque contiene datos de menores.
- **Cambios en la base de datos**:
  1. Crea una migración nueva con `npx supabase migration new nombre` y prueba en local con `npm run db:reset`, `npm run db:test` y `npm run smoke`.
  2. Aplícala en la nube con `npx supabase db push --linked`.
  3. Regenera los tipos con `npm run db:types`.
- **Días de entrenamiento**: Lunes y miércoles se dedujeron de las notas de disponibilidad, también para las categorías de voley (copiadas de las de fútbol sala). Revísalo en **Admin → Categorías**, donde además se elige el deporte de cada categoría.
- **Nueva temporada**: actualiza la temporada de las categorías y cambia el estado de los jugadores que se van a «Baja». Así se conserva su historial.

---

## 6. Publicar una actualización que cambia la base de datos

Cuando una versión incluye una migración nueva en `supabase/migrations/`, **el orden importa**: la web nueva necesita la base de datos ya migrada.
`npx supabase db push --linked` aplica solo las migraciones que falten.

> **Siempre con `--linked`.** Desde la CLI de Supabase v3 (la del proyecto), `db push` sin `--linked` se aplica a la base de datos
> **local** y no a la de la web: el comando terminaría «bien» pero la web real quedaría sin migrar.

| Migración | Qué añade | Riesgo |
| --- | --- | --- |
| `20261031120000_sports_trainings.sql` | Deportes, entrenamientos planificados, revisiones libres, estados de compromisos | Elimina las 6 columnas antiguas de revisiones (sus textos se conservan en `body`) |
| `20261101120000_matches_polls.sql` | Partidos (convocatoria, asistencia, resultado) y estado de la encuesta de WhatsApp | Solo añade tablas y funciones |
| `20261102120000_sets_lineups_library.sql` | Resultado de voley por sets, alineaciones y biblioteca de ejercicios | Solo añade; los partidos de voley anteriores con marcador numérico se conservan y siguen siendo editables |
| `20261103120000_finish_and_review_links.sql` | «Finalizar» entrenamientos y partidos, y revisiones vinculadas a un evento (una por evento) | Solo añade columnas, pero **cambia la función `save_review`**: entre la migración y el `git push` la web antigua no puede guardar revisiones. Haz los dos pasos seguidos |
| `20261118120000_calendar_meetings_integrity.sql` | Calendario (`calendar_events`), actas (`meetings`), `save_match_day` y triggers de integridad (convocatoria de la categoría, categoría bloqueada con convocatoria o lista, no finalizar antes del día) | Solo añade objetos. Los triggers solo afectan a cambios nuevos: los datos existentes no se tocan |
| `20261128120000_followup_owner_school_commitments.sql` | Responsable de los seguimientos (`player_notes.follow_up_owner` + RPC `set_note_follow_up_owner`) y compromisos de «Toda la escuela» | Los seguimientos que ya existían pasan a tener como responsable a su autor. **Quita la función `player_last_news`** («Sin noticias», retirada): la web antigua fallaría solo en esa tarjeta, así que migración y `git push` seguidos |
| `20261205120000_set_lineups_dni.sql` | Alineaciones de voley por set (`match_set_lineups` + RPC `set_match_set_lineup`), DNI (`player_documents`) y bucket privado `dni` de Storage con sus permisos | La rotación de voley ya guardada **pasa al Set 1**: la web antigua la vería vacía hasta publicar la nueva, así que migración y `git push` seguidos. Fútbol sala no cambia |
| `20261212120000_commitment_owners_generic_links.sql` | Responsables de los objetivos (`commitment_owners` + RPC `set_commitment_owners`) y enlaces genéricos `https://` en la Biblioteca | Solo añade y relaja: los objetivos existentes quedan como «Todos» |

1. **Copia de seguridad**:

   ```bash
   npx supabase db dump --linked --data-only -f backups/antes-de-migrar-AAAA-MM-DD.sql
   ```

2. **Aplicar la migración** en Supabase:

   ```bash
   npx supabase db push --linked
   ```

   (Sin CLI: pega el contenido del archivo de la migración en **SQL Editor** y ejecútalo una vez.)
3. **Comprobar** en Supabase → Table Editor que existen las tablas y columnas nuevas (por ejemplo, las tablas `calendar_events` y `meetings`,
   o `finished_at` en `training_sessions` y `matches`).
4. **Publicar la web**: `git add .`, `git commit -m "…"` y `git push`. Vercel la despliega solo en 1–2 minutos.

La Edge Function `admin-users` no cambia con esta migración y no hace falta volver a desplegarla.

> Trabajar en local con `.env.local` apuntando a producción modifica los datos reales. Para pruebas, usa el Supabase local
> (`npm run db:start`) y sus claves (`npx supabase status`).

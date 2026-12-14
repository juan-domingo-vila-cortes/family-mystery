# Family Mystery · El veredicto final

Frontend estático (GitHub Pages) + Supabase (Postgres, RLS, funciones RPC). Todo lo crítico ocurre en el servidor.

## Cómo garantiza los dos intentos
- Las tablas tienen **RLS activo sin políticas** y sin privilegios para `anon`: el navegador no puede leer ni escribir nada directamente (ni el culpable, ni los hashes, ni los contadores).
- El cliente solo puede llamar a 3 funciones: `fm_status`, `fm_lookup` (no consume) y `fm_accuse` (única que consume).
- `fm_accuse` valida la contraseña (bcrypt), **bloquea la fila del equipo con `FOR UPDATE`**, comprueba el límite, inserta la declaración y actualiza el contador en una sola transacción. Dos solicitudes simultáneas se serializan.
- Segunda barrera: `unique (team_id, attempt_no)` + `check (attempt_no in (1,2))` hacen imposible una tercera fila.
- Idempotencia: cada confirmación lleva un `op_id` (UUID) único; repetirlo devuelve el resultado ya guardado sin consumir otro intento.
- El estado vive en la base de datos: dispositivo, navegador, IP, cookies o recargas no influyen. Los equipos son independientes.
- Fuerza bruta: tras 5 contraseñas erróneas, el equipo queda 60 s sin poder autenticarse.

## Puesta en marcha
1. Crea un proyecto en [supabase.com](https://supabase.com).
2. SQL Editor: ejecuta `supabase/schema.sql`. Luego edita las contraseñas de `supabase/seed.local.sql` (ya incluye personajes, culpables y cómplice; está en `.gitignore`) y ejecútalo.
3. **Fotos:** Storage › crea el bucket público `personajes`, sube `0472.jpg`, etc., y actualiza `characters.photo_url` (ver el final de `seed.local.sql`). Sin foto se muestran las iniciales.
4. **Administrador:** Authentication › Users › Add user (correo + contraseña). Luego, en SQL: `insert into admin_users select id from auth.users where email='tu@correo';`
5. `config.js`: pega la *Project URL* y la *anon key* (Settings › API). **Nunca** la `service_role`.
6. Los culpables ya vienen definidos por equipo en `seed.local.sql` (Naranja → 3405 sin cómplice, Azul → 5167 con cómplice 0639). Pueden cambiarlos desde `admin.html`.
7. GitHub: sube SOLO los archivos del sitio (index.html, admin.html, app.js, styles.css, config.js y assets/), NUNCA la carpeta `supabase`; sube la carpeta a un repositorio › Settings › Pages › *Deploy from a branch* › `main` / root. El sitio queda en `https://usuario.github.io/repo/` y el panel en `/admin.html`.

## Administración
- Contraseñas de equipos y culpable/cómplice por equipo: desde `admin.html`.
- Personajes, códigos y fotos: Table Editor › `characters`.
- Reinicio de intentos: no existe en el sitio público. Solo desde el SQL Editor, por ejemplo `update teams set attempts_used=0,status='active',result=null; delete from declarations;`.

## Pruebas
| # | Escenario | Dónde |
|---|-----------|-------|
| 1-6, 8-10 | Intentos, bloqueo, equipos independientes, victoria, cancelar sin consumir, repetición idempotente | `supabase/tests.sql` (termina en ROLLBACK; ejecútalo antes de la partida real o en un proyecto de pruebas) |
| 7 | Dos o más dispositivos simultáneos | `node tests/concurrency.mjs <URL> <ANON_KEY> <equipo> <clave> <código incorrecto>` |
| Manual | Flujo visual, móviles, recarga y cambio de dispositivo | Abre el sitio en dos navegadores |

**Estado:** estas pruebas están escritas pero no se han ejecutado contra un proyecto real de Supabase; ejecútalas tras el paso 2 y antes del evento. Tras las pruebas, reinicia los datos como se indica arriba.

## Identidad visual
Se tomó de los SVG entregados: pieza de puzzle con interrogación y goteo naranja (#F1552B), verde petróleo (#0F1C1D) y crema (#FDF8ED), tipografía redondeada tipo *bubble* (Chewy) y las ilustraciones sombrero, lupa, pieza y huellas. El equipo azul usa #2F62EA con la misma estructura. El goteo superior se anima al entrar.

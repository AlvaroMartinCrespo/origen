# Operaciones

## Despliegue inicial

1. Crear Cloud Firestore en modo producción con identificador `(default)` y un proyecto Vercel. No se ha desplegado ningún servicio desde este repositorio.
2. Desplegar reglas e índices: `npx firebase-tools deploy --only firestore --project TU_PROJECT_ID`. Esperar a que estén construidos. Las colecciones se crean al escribir; no se ejecuta SQL ni seed.
3. Configurar en local y Vercel `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, Gemini y los secretos de `.env.example`. La cuenta necesita permisos de lectura/escritura en Firestore. No usar prefijo `NEXT_PUBLIC_` ni publicar el JSON de servicio. La clave PEM admite saltos reales o `\n`.
4. Definir `NEXT_PUBLIC_SITE_URL` con dominio final y HTTPS, no la URL de una preview.
5. Mantener indexación desactivada hasta completar responsable editorial, contacto, permisos de fuentes y revisión de contenido.
6. Confirmar las cuotas vigentes de Gemini y el plan de Vercel. Hobby puede no permitir uso comercial y limita la frecuencia del cron.

## Cron

`vercel.json` programa dos tareas diarias, en UTC:

| Hora  | Operación                                                  |
| ----- | ---------------------------------------------------------- |
| 04:20 | `/api/cron/daily`: descubrir, generar y publicar en orden. |
| 12:20 | `/api/cron/daily-retry`: recuperar la misma reserva si sigue pendiente y es elegible. |
| 05:00 | `/api/cron/measure`: importar un lote de métricas.         |

Vercel añade `Authorization: Bearer CRON_SECRET` si el secreto está configurado. No se permite ejecutar estos endpoints sin él. Con esta frecuencia, un backlog de más de una generación tarda varios días en vaciarse: aumentar frecuencia exige revisar plan, costes y presupuesto. Los trabajos no se procesan en un bucle serverless largo.

La tarea editorial tiene `maxDuration=120`; verificar que el plan permite esa duración. Es una única cadena para no depender del orden de invocaciones independientes. Las rutas `/api/cron/discover`, `/api/cron/generate` y `/api/cron/publish` siguen disponibles para ejecuciones manuales autenticadas.

## Publicación automática y revisión

La generación manual y automática guarda y publica directamente el artículo válido en una transacción. No requiere aprobación ni revisor. Las fuentes son opcionales; las citas incluidas deben corresponder a material aportado. Los controles de sensibilidad y puntuación se registran como avisos, sin bloquear por revisión humana. Se rechazan respuestas inválidas, citas no respaldadas y duplicados detectados. Gemini, Firestore y cuota disponible siguen siendo necesarios.

El cron diario reserva una nueva solicitud por día y procesa exclusivamente esa reserva por ID. Los trabajos antiguos pendientes se conservan para diagnóstico y no bloquean la reserva diaria. Puede recuperar adicionalmente una programación antigua vencida válida por día. El botón Publicar ahora permanece en el listado y detalle de `scheduled` y `review` antiguos; ignora la fecha y no requiere aprobación. Los artículos antiguos en `review` no se publican en bloque.

Los cron se activan al desplegar en producción en Vercel con `CRON_SECRET`; comprueba en Settings > Cron Jobs que `/api/cron/daily` está habilitado. El horario es UTC y Hobby puede ejecutarlo en cualquier minuto de la hora. El log `Generacion diaria publicada` y `generationStatus: published` confirman una nueva publicación; una respuesta HTTP 200 sola no la garantiza. Vercel no reintenta automáticamente una invocación fallida; Origen configura una segunda ejecución diaria independiente; solo reintenta la reserva del mismo día si es elegible. No corren desde `npm run dev`. Para una ejecución extraordinaria, llamar al endpoint autenticado desde una herramienta segura, sin versionar secretos.

## Incidencias de trabajos

Consultar `/admin` o la colección privada `generation_jobs` en Firebase Console. Sus campos de diagnóstico son `status`, `attempts`, `error_message`, `run_after`, `locked_at` y `claim_token`.

- `idle`: no hay trabajo elegible.
- `deferred`: presupuesto sin hueco; conserva intentos y espera otra ejecución. El presupuesto diario vuelve a estar disponible a las 00:00 UTC.
- `retry-or-failed`: consultar el error privado y número de intentos. El contenido inválido no se publica.
- Worker `running` durante más de diez minutos: la siguiente reclamación puede recuperarlo con un nuevo token.
- `current-topic`: tema actual con fuentes recuperadas; `analysis`: tema actual sin texto verificado; `future-analysis`: respaldo de futuro si no hay candidatos; `already-queued`: ya se reservó la selección de hoy.
- Descargas rechazadas: revisar dominio autorizado, tamaño, redirecciones, disponibilidad y derechos de uso. No desactivar TLS ni aceptar URLs arbitrarias para sortearlo.

Tras corregir la causa, un operador puede reactivar un trabajo fallido:

En Firebase Console, confirmar que su estado es `failed` y establecer `status=pending`, `attempts=0`, `run_after` con una fecha ISO UTC actual y `error_message=null`. No editar una reclamación `running` ni su token.

Esto no borra el consumo ya reservado. No reenviar el mismo tema creando slugs artificialmente distintos.

## Administración

`ADMIN_SECRET` es una credencial compartida de arranque, no una solución de cuentas multiusuario. Exigir un secreto aleatorio largo y HTTPS. La cookie es httpOnly, SameSite Strict, firmada y caduca en ocho horas. Rotar la clave invalida todas las sesiones. Las acciones se autentican en servidor y Next comprueba su origen.

El panel presenta inicialmente las últimas 10 páginas y 10 trabajos. Cada listado carga otros 10 mediante «Mostrar más», con un cursor de fecha e identificador; no consulta las métricas ni los totales de consumo. El registro de uso y las cuotas de IA siguen activos en el servidor. No hay editor de contenido todavía; los controles siguen visibles y el contenido o las referencias inválidas no se publican.

## Search Console

Habilitar la API en Google Cloud, crear cuenta de servicio y dar a su email lectura de la propiedad verificada. Configurar email, clave PEM y propiedad (`sc-domain:dominio` o URL-prefix exacto) únicamente en el servidor.

La integración usa OAuth de solo lectura, lotes de 1.000 filas y cursor persistente. Solo importa URLs canónicas de artículos del dominio configurado. Usa tres días de margen y reprocesa siete días de forma idempotente. No detecta citas de asistentes, no fuerza indexación y no mide visitas o clics sociales. La API puede omitir datos y no equivale a analítica completa.

## Listados publicos

La portada muestra tres artículos por página; las páginas temáticas conservan su paginación de doce. Si el índice compuesto temático de Firestore falta o está en construcción, la consulta de categorías y relacionados utiliza temporalmente el índice general de publicaciones, filtrando por `topic_slug` en lotes con cursores. Esta alternativa puede consumir más lecturas; desplegar `firestore.indexes.json` sigue siendo recomendable. La información editorial por artículo se muestra en administración y la política general permanece en Sobre Origen.

## Archivo y revalidación

El panel permite archivar sin borrar revisiones. Invalida catálogo, artículo, sitemap, RSS y `llms.txt`; las consultas públicas excluyen después la página y sus fuentes. La API privada `POST /api/revalidate` acepta `{ "path": "/slug" }` con un secreto independiente y rutas locales limitadas.

Antes de automatizar poda: acordar un periodo mínimo de observación, consolidación, redirecciones, revisión de enlaces y recuperación. Hoy no se archiva automáticamente por ausencia de impresiones.

## Retención y costes

Los intentos quedan en `ai_usage`, con tokens de respuestas válidas. Aún no se calculan importes monetarios ni tokens de respuestas inválidas: contrastar el consumo real con el proveedor. Antes de escalar, añadir alertas, retención de payloads/revisiones y reconciliación de costes.

La monitorización externa está preparada mediante `bots-monitor`; solo se activa al configurar sus variables. Revisar también logs de Vercel y trabajos en el panel. La difusión social requiere primero elegir redes y permisos; no se envía contenido a redes sociales automáticamente.

## bots-monitor

Configurar `BOTS_MONITOR_URL` (URL base HTTPS sin `/api`), `BOTS_SHARED_KEY`
(la misma clave del servidor del monitor) y `BOT_NAME` (por defecto `origen`)
en `.env.local` y en el hosting. Nunca versionar claves reales. Volver a desplegar
tras configurarlas. No se han provisionado credenciales ni se ha probado una llamada
real al servicio desde este repositorio.

El cliente envía `x-api-key` y `x-bot-name`. La primera petición crea el bot;
cambiar el nombre crea otro. Cada evento o error actualiza también su señal de vida,
por lo que los cron diarios y sus etapas no necesitan un ping separado ni `setInterval`.
Existe `reportPing(intervaloEnSegundos)` para un registro inicial con una frecuencia
distinta: el intervalo solo se aplica al crear el bot, no actualiza bots existentes.

| Acción                     | Origen                           |
| -------------------------- | -------------------------------- |
| `daily_editorial_pipeline` | Cadena editorial diaria completa |
| `discover_topics`          | Cron de descubrimiento           |
| `generate_article`         | Cron de generación               |
| `publish_articles`         | Cron de publicación              |
| `measure_search_console`   | Cron de medición                 |
| `approve_article`          | Aprobación editorial autenticada |
| `archive_article`          | Archivado autenticado            |
| `revalidate_content`       | API privada de revalidación      |
| `manual_generate_article`  | Comando manual de generación     |

Los reportes usan `await`, timeout de cinco segundos, no siguen redirecciones y
no propagan fallos del monitor. Sin URL o clave no hacen peticiones. Solo se reportan
estados y contadores seleccionados, nunca payloads, errores originales, secretos
ni el nombre del revisor. Para diagnosticar un error se consultan los registros
privados y trabajos de la aplicación.

`retry-or-failed`, errores parciales de descubrimiento y aprobaciones rechazadas
producen `/api/error`, aunque la operación conserve su respuesta original. `idle`,
`deferred`, `already-queued` y los análisis sin fuentes son estados normales y producen `/api/event`.
Las peticiones no autorizadas no ejecutan acciones ni generan reportes. La integración
no cambia los estados HTTP existentes.

Tras desplegar, ejecutar un cron autenticado y comprobar su acción en el dashboard.
Un último error deja el bot en rojo; un éxito posterior lo deja en aviso durante
24 horas. La ausencia de señales durante el umbral del monitor también lo marca
como caído. El monitor no sustituye los registros privados ni garantiza que se
haya ejecutado cada cron individual: los cron comparten la identidad `origen`.

## Creacion manual desde administracion

El boton «Crear publicacion» de `/admin` genera un articulo sin pedir titulo ni tema
y sin esperar al cron. Requiere una sesion de administrador
y las mismas credenciales de Firebase e IA que el proceso diario.

La accion genera solo el trabajo solicitado y publica solo el articulo resultante
si supera los controles editoriales. El contenido no apto queda en revision.
Manual y cron reunen fuentes de actualidad generalista con el mismo descubrimiento.
Gemini decide el asunto relevante, el titulo y una categoria abierta, evitando titulos
ya publicados. No hay un catalogo tematico cerrado: las categorias destacadas son navegacion.
El modo manual no lee ni consume las reservas de seleccion y publicacion diaria:
la automatizacion de Vercel sigue funcionando. Se persiste el titulo y la categoria
elegidos por Gemini, nunca el identificador interno de la solicitud.
Las selecciones autonomas sin una fuente recuperada y citada quedan en revision.
Las cuotas de IA siguen siendo compartidas; si se agotan, el trabajo queda pendiente
para una ejecucion posterior. Los estados y errores del trabajo se consultan en la cola.

## Registros y diagnostico de fallos

Todo el pipeline escribe en la consola del **servidor** con el prefijo `[origen:zona]`
(`manual-publication`, `discovery`, `generation`, `gemini`, `publishing`, `cron`).
En local aparecen en la terminal donde corre `npm run dev`; en Vercel, en
*Logs* de la funcion. Los secretos de entorno se sustituyen por `[oculto]`.

- **Creacion manual** (`/admin`): cada fase (descubrimiento, generacion, publicacion)
  registra inicio, resultado y duracion. Un fallo imprime la causa real (mensaje,
  codigo de Firestore, pila y causa encadenada) y redirige con `?creation=failed&step=<fase>`.
- **Pantalla y consola del navegador**: solo muestran la fase que fallo, nunca el
  detalle interno. El detalle esta siempre en los registros del servidor.
- **Generacion**: un fallo de Gemini incluye el cuerpo de la respuesta de Google
  (clave invalida, modelo inexistente, cuota...) y queda tambien en `error_message`
  del trabajo, visible en la tabla *Cola reciente*.
- **Descubrimiento**: cada feed o fuente que falla se registra con su URL y su causa.


### Si un articulo publicado devuelve HTTP 500 / React #441

El error #441 es un error generico de renderizado del servidor en produccion.
En los logs de Vercel, filtra por el slug del articulo y busca `[origen:article]`.
`read-published-page` identifica un fallo de lectura/validacion principal;
`read-related-pages` identifica un fallo de la consulta complementaria, que ya
no impide mostrar el articulo. La pantalla de error muestra el digest de Next
cuando esta disponible, sin revelar mensajes privados.

En Firebase, comprueba que el indice compuesto de `pages` con `status` ASC,
`topic_slug` ASC y `published_at` DESC esta habilitado, ademas del indice general.
El indice ya esta definido en `firestore.indexes.json`. Para desplegar solo los
indices en el proyecto correcto (sin tocar las reglas):

```bash
npx firebase-tools deploy --only firestore:indexes --project TU_PROJECT_ID
```

Comprueba el estado de los indices en la consola de Firestore y espera a que
esten habilitados. Si el proyecto es compartido, revisa los indices existentes
antes de aceptar cambios o eliminaciones. Verifica la URL del articulo y su hub
tematico tras el despliegue. No es necesario regenerar articulos ni borrar datos.

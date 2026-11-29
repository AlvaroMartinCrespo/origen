# Modelo de datos

La persistencia activa es Cloud Firestore, base `(default)`. Las colecciones se crean con las primeras escrituras; no hay tablas ni seed que aplicar. Los archivos de `supabase/` son historicos y no se usan en ejecucion. No se han importado datos de ningun servicio remoto.

## Colecciones

| Ruta                                  | Identificador y contenido                                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `topic_candidates/{id}`               | Hash SHA-256 de la URL; titulo, fuente, puntuacion, fecha y estado de descubrimiento.                           |
| `generation_jobs/{id}`                | Hash del tema normalizado; payload, estado, intentos, proxima ejecucion y token/fecha de reclamacion.           |
| `pages/{id}`                          | UUID; slug, tema, contenido, fuentes sin texto original, controles de calidad y fechas de publicacion/revision. |
| `pages/{id}/revisions/{id}`           | UUID; version de contenido y prompt usados.                                                                     |
| `page_slugs/{id}`                     | Hash del slug; relacion con `page_id` para resolver URLs y reservar slugs de forma unica.                       |
| `ai_usage/{id}`                       | UUID; reserva de cuota, trabajo, fecha, modelo y tokens registrados.                                            |
| `site_settings/ai_budget`             | Reservas diarias utilizadas para serializar el presupuesto global.                                              |
| `site_settings/search_console_cursor` | Cursor de fecha y fila del importador de Search Console.                                                        |
| `metrics_daily/{id}`                  | Hash de pagina/fecha; clics, impresiones, CTR y posicion.                                                       |

Los temas y limites permanecen en `pipelineConfig`, no en una coleccion sembrada. Las fechas persistidas son cadenas ISO UTC, no valores `Timestamp`. Los relacionados se calculan sobre paginas publicadas del mismo tema; no existe una coleccion `page_links` activa.

## Estados y calidad

`site_settings/daily_discovery` guarda el dia UTC y el trabajo seleccionado; `site_settings/daily_publication`, el dia y slug publicados. Se actualizan en las transacciones respectivas para impedir varios temas o publicaciones diarias por cron concurrentes. Las fuentes son opcionales; una cita inventada sigue fallando calidad.

- Trabajos: `pending`, `running`, `completed` o `failed`. La reclamacion caduca a los diez minutos y un token impide que un worker anterior complete la ejecucion recuperada.
- Paginas: `draft`, `review`, `scheduled`, `published` o `archived`.
- Todas las generaciones validas guardan directamente como `published`, con `published_at` real, `scheduled_at=null` y `auto_publish=false`.
- Los estados `review` y `scheduled` permanecen para documentos historicos; no se crean nuevas entradas en estos estados.
- No se inventan `reviewed_by` ni `last_reviewed_at`. Los controles editoriales se conservan como avisos, y las comprobaciones tecnicas de contenido, referencias y duplicados siguen activas.

## Consistencia y acceso

Las operaciones de encolado, reclamacion, reserva de cuota, finalizacion y publicacion usan transacciones. La finalizacion guarda pagina, fuentes, controles, revision, slug y estado del trabajo atomicamente. La publicacion de entradas antiguas valida el contrato y las citas y conserva la primera fecha publica.

Firebase Admin se ejecuta exclusivamente en servidor y omite las reglas de cliente. Por ello, las consultas publicas exigen `status=published` y `published_at` no futura; las reglas deniegan todo acceso directo al cliente. El panel exige autenticacion antes de consultar documentos privados.

Los indices compuestos y exclusiones estan versionados en `firestore.indexes.json`; las reglas, en `firestore.rules`. Deben desplegarse al proyecto real y los indices deben terminar de construirse. Los campos grandes de contenido, fuentes, controles y payload no se indexan. El sitemap usa cursores de 500 documentos; los upserts de metricas se dividen en lotes de 450.

La suite de integracion utiliza el emulador oficial y un proyecto `demo-` local, nunca credenciales o datos de produccion. El emulador no exige los indices compuestos de produccion.

# Modelo de datos

La fuente de verdad es `supabase/migrations/0001_initial.sql`; el seed solo inserta los tres hubs iniciales y nunca crea noticias ficticias.

| Tabla              | Responsabilidad                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| `topics`           | Hubs con slug único, nombre, descripción y jerarquía opcional.                                         |
| `topic_candidates` | Titulares descubiertos, fuente, puntuación, fecha y estado de cola.                                    |
| `pages`            | Contenido JSON, campos SEO, slug inmutable por convención, hub, estado y fechas reales.                |
| `page_sources`     | URL, título y fecha de acceso; no expone el texto recuperado.                                          |
| `page_links`       | Aristas relacionadas, contextuales o de hub, sin autoenlaces. Actualmente se generan las relacionadas. |
| `page_revisions`   | Instantáneas del contenido y versión de prompt.                                                        |
| `quality_checks`   | Resultado, explicación y fecha de cada control.                                                        |
| `generation_jobs`  | Payload privado, deduplicación, intentos, token de reclamación y página resultante.                    |
| `ai_usage`         | Reserva por intento/modelo y tokens informados por generaciones correctas.                             |
| `site_settings`    | Configuración persistida y cursor de Search Console.                                                   |
| `social_posts`     | Base para la futura cola de difusión; aún no tiene worker.                                             |
| `metrics_daily`    | Impresiones, clics, CTR y posición por página/fecha. `visits` queda nulo si no se mide.                |

## Estados

```text
candidato descubierto -> queued / rejected
trabajo pending -> running -> completed
					   -> pending (reintento) / failed
pagina review -> scheduled -> published -> archived
```

El esquema también admite `draft`, reservado para la edición futura. No hay transición de un borrador directamente a publicación desde la interfaz.

## Seguridad

RLS está habilitada en todas las tablas. `anon` y `authenticated` solo tienen lectura de hubs, páginas publicadas cuya fecha ya ha llegado y sus fuentes/enlaces públicos. Los demás objetos son exclusivos de `service_role`. Las funciones del pipeline revocan ejecución a `PUBLIC`, `anon` y `authenticated`.

Las tablas de trabajos y uso nunca se consultan desde el cliente público. Los textos originales recuperados permanecen en payloads privados, cuya retención deberá limitarse antes de aumentar el volumen.

## Funciones transaccionales

- `claim_generation_job`: reclama una unidad y recupera workers caducados sin superar el máximo de intentos.
- `reserve_ai_request`: reserva presupuesto antes de contactar al proveedor.
- `complete_generation`: persiste contenido, fuentes, controles y revisión y completa el trabajo con token válido.
- `approve_page`: exige controles completos y revisor antes de programar.
- `publish_due_pages`: publica lotes aprobados y registra enlaces relacionados bidireccionales.

Las pruebas con PGlite ejecutan la migración y comprueban RLS, permisos, cuota, aprobación, finalización atómica, fuentes privadas y conexiones públicas. Eso no sustituye una prueba de integración sobre el Supabase que se vaya a desplegar.

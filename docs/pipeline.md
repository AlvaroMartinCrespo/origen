# Pipeline editorial

Vercel ejecuta `/api/cron/daily` a partir de las 04:20 UTC. La ruta autentica antes de trabajar y encadena descubrimiento, generación y publicación en orden, reportando cada etapa a `bots-monitor`. Las rutas de cada etapa se conservan para operaciones manuales, pero ya no son cron independientes. La tarea diaria dispone de `maxDuration=120`; el plan de alojamiento debe admitir esa duración.

## 1. Solicitud editorial

`GET /api/cron/discover` y el botón Crear publicación solo encolan una solicitud de actualidad. No consultan RSS, candidatos ni páginas externas. La reserva diaria en `site_settings/daily_discovery` permanece transaccional; el botón manual no consume esa reserva.

## 2. Cola y brief

El identificador interno del trabajo es único; no es el título final. Para actualidad se encola `sources: []` y se envía a Gemini la fecha y los títulos existentes. Gemini selecciona el tema, investiga con `google_search` y devuelve el artículo final en la misma petición. Los enlaces se extraen exclusivamente de `groundingMetadata`, nunca del JSON redactado. Se requieren al menos dos URLs distintas con soporte de grounding; no equivalen a una verificación editorial independiente ni aseguran que sean medios independientes. Si faltan, se reintenta sin publicar una noticia sin referencias. Los enlaces pueden ser redirecciones de Google.

**Importante: autorización contractual.** Las [condiciones de Gemini API](https://ai.google.dev/gemini-api/terms#grounding-with-google-search) restringen la exhibición y almacenamiento de los resultados de Google Search a quien inició la consulta y a usos específicos. Este flujo de blog público no se debe activar bajo esas condiciones estándar. `GEMINI_PUBLIC_GROUNDING_AUTHORIZED` está desactivado por defecto y solo debe fijarse a `true` si se dispone de autorización contractual de Google para almacenamiento, redistribución y presentación de las citas y se cumplen las condiciones aplicables sobre Search Suggestions. Sin esa autorización, emplear un proveedor de búsqueda que permita publicar y conservar resultados, integrado como herramienta de Gemini. Esta alternativa requiere otra integración y no está implementada aquí.

El cron procesa el trabajo elegible más antiguo (puede ser un reintento previo), y la creación manual procesa su propia solicitud.

El CLI temático con `--source` conserva el flujo anterior de fuentes explícitas; no forma parte del botón ni del cron diario.

## 3. Generación

`GET /api/cron/generate` reclama un único trabajo mediante una transacción de Firestore. La reclamación lleva token y caduca a los diez minutos. Un worker recuperado recibe un token diferente, por lo que una ejecución antigua no puede completar su transacción.

La reserva de cuota se serializa sobre `site_settings/ai_budget` en una transacción que también crea el registro de uso. Cuenta todos los intentos antes de llamar a Gemini: por defecto, dos solicitudes por minuto y diez por día UTC. Estos valores **no describen las cuotas comerciales de Google**: deben ajustarse a las del proyecto real.

Si no hay cuota, se difiere el trabajo sin consumir un intento. Los errores reintentan con espera exponencial hasta tres intentos. El proveedor dispone de un timeout de 90 segundos para actualidad (45 para CLI temático) y exige una respuesta completa, JSON válido y contrato Zod correcto.

## 4. Calidad y revisión

Controles actuales:

- Contrato completo y límites de cada campo.
- Tres secciones y 350 palabras como mínimo.
- Para actualidad se exigen dos referencias de grounding; para el CLI temático las fuentes siguen siendo opcionales. Cualquier cita incluida debe corresponder a material recuperado o a metadatos de Google Search. Las secciones sin evidencias usan una lista de citas vacía.
- Duplicidad léxica del título respecto al catálogo consultado.
- Indicador del modelo y términos sensibles en texto, FAQ, entidades y temas sugeridos.

No se comprueba semánticamente que cada cita sostenga todas las afirmaciones. **Los artículos aptos se guardan en `scheduled` automáticamente; los demás, en `review`.** Texto, fuentes, controles, versión, slug y finalización del trabajo se guardan en una única transacción. La programación automática no rellena `last_reviewed_at` ni `reviewed_by`.

Para revisar contenido sensible, la administración exige leer el artículo y consignar revisor. La aprobación vuelve a exigir en una transacción los controles de esquema, estructura, fuentes y duplicidad. Solo el control de sensibilidad puede fallar porque la aprobación es humana y explícita. Los demás controles no se pueden saltar desde el panel.

## 5. Publicación

`GET /api/cron/publish` publica a las 04:20 UTC como máximo una página por día UTC, verificando de nuevo todos los controles para las automáticas y la revisión explícita para las manuales. Examina hasta cinco programadas vencidas y devuelve a revisión las que dejan de ser aptas. `site_settings/daily_publication` reserva la publicación en la misma transacción: reintentar o ejecutar varios cron no publica otra página ese día. Conserva la primera fecha pública y deja el resto de páginas programadas para días siguientes.

Los relacionados se calculan sobre hasta cuatro artículos públicos recientes del mismo hub. Se revalidan artículos, portada, hubs, sitemap, RSS y `llms.txt`. Archivar un artículo también lo excluye de las consultas públicas y de relacionados.

La ausencia de referencias impide generar una publicación autónoma de actualidad. La ejecución diaria sigue dependiendo de Firebase, Gemini, cuota y contenido válido: no puede garantizarse una publicación ante una caída del proveedor o un control estructural fallido. No se repite contenido ni se inventan datos para cubrir una fecha.

El enlazado contextual dentro de párrafos y su auditoría avanzada quedan pendientes. No se insertan enlaces inventados por la IA.

## 6. Medición

`GET /api/cron/measure` importa Search Console con tres días de margen y una ventana de siete días. Procesa lotes de 1.000 filas y guarda cursor para continuar si quedan datos. Las métricas se sobrescriben idempotentemente por página y fecha, no se suman en cada reintento.

La difusión social, la analítica de visitas y la poda automática no están activadas ni se simulan.

# Pipeline editorial

Vercel ejecuta `/api/cron/daily` a partir de las 04:20 UTC y `/api/cron/daily-retry` a partir de las 12:20 UTC; ambas usan la misma reserva diaria. La ruta autentica antes de trabajar y encadena descubrimiento, generación y publicación en orden, reportando cada etapa a `bots-monitor`. Las rutas de cada etapa se conservan para operaciones manuales, pero ya no son cron independientes. La tarea diaria dispone de `maxDuration=120`; el plan de alojamiento debe admitir esa duración.

## 1. Solicitud editorial

`GET /api/cron/discover` y el botón Crear publicación solo encolan una solicitud de actualidad. No consultan RSS, candidatos ni páginas externas. La reserva diaria en `site_settings/daily_discovery` permanece transaccional; el botón manual no consume esa reserva.

## 2. Cola y brief

El identificador interno del trabajo es único; no es el título final. Para el flujo automático/manual se usa `sources: []`, incluso en antiguos trabajos autónomos pendientes. El calendario (`src/config/editorial.ts`) reparte veinte ámbitos temáticos y seis perspectivas. Gemini recibe el tema, el enfoque, los últimos 500 títulos no archivados y hasta 40 resúmenes recientes acotados. Selecciona un subtema específico y escribe un análisis de texto en una sola petición sin herramientas de búsqueda. El contenido no es actualidad verificada. Los enlaces inventados se descartan. El modelo predeterminado es `gemini-3.5-flash-lite`; se mantiene la configuración por entorno. La variable `GEMINI_PUBLIC_GROUNDING_AUTHORIZED` ya no es necesaria. Las publicaciones anteriores y sus fuentes se conservan.

El cron procesa el trabajo elegible más antiguo (puede ser un reintento previo), y la creación manual procesa su propia solicitud.

El CLI temático con `--source` conserva el flujo anterior de fuentes explícitas; no forma parte del botón ni del cron diario.

## 3. Generación

`GET /api/cron/generate` reclama un único trabajo mediante una transacción de Firestore. La reclamación lleva token y caduca a los diez minutos. Un worker recuperado recibe un token diferente, por lo que una ejecución antigua no puede completar su transacción.

La reserva de cuota se serializa sobre `site_settings/ai_budget` en una transacción que también crea el registro de uso. Cuenta todos los intentos antes de llamar a Gemini: por defecto, dos solicitudes por minuto y diez por día UTC. Estos valores **no describen las cuotas comerciales de Google**: deben ajustarse a las del proyecto real.

Si no hay cuota, se difiere el trabajo sin consumir un intento. Los errores transitorios reintentan con espera exponencial hasta tres intentos; los 429 esperan al menos 15 minutos y los errores de configuración o cuota explícita cero no se reintentan. El proveedor dispone de un timeout de 60 segundos y exige una respuesta completa, JSON válido y contrato Zod correcto.

## 4. Calidad y publicación directa

Controles actuales:

- Contrato completo y límites de cada campo.
- Tres secciones y 350 palabras como mínimo.
- Las fuentes son opcionales; el flujo autónomo no tiene fuentes. El CLI puede aportar fuentes explícitas en temas no autónomos. Las secciones sin evidencia usan una lista de citas vacía.
- Duplicidad léxica de títulos y resúmenes respecto al catálogo reciente. Si un análisis autónomo es demasiado parecido, se rechaza antes de guardar y el siguiente intento cambia su enfoque. No es una comprobación semántica completa.
- Indicador del modelo y términos sensibles en texto, FAQ, entidades y temas sugeridos.

No se comprueba semánticamente que cada cita sostenga todas las afirmaciones. **Todas las generaciones válidas (manuales, automáticas y recuperadas de la cola anterior) se guardan directamente como `published`.** Texto, fuentes, controles, versión, slug, fecha pública y finalización del trabajo se guardan en una única transacción. No se crean estados `scheduled` ni `review` para nuevos artículos ni se inventan revisores. La estructura editorial y sensibilidad se registran como avisos; el contrato de contenido, las citas válidas y la deduplicación son comprobaciones técnicas obligatorias. Los trabajos que fallan se reintentan o se marcan como fallidos, sin crear un artículo pendiente de aprobación.

## 5. Publicación

El cron diario genera y publica en la misma ejecución. La reserva diaria de descubrimiento evita encolar más de una nueva solicitud automática por día UTC. La generación reclama por ID el trabajo reservado para ese día, sin consultar los índices de la cola ni recuperar trabajos antiguos. Una segunda ejecución no repite una publicación ya completada; los límites de cuota y reintentos siguen vigentes.

`GET /api/cron/publish` se conserva para recuperar como máximo una programación antigua vencida por día UTC, sin pedir revisor. Los artículos antiguos en `review` no se publican masivamente: el administrador conserva el botón Publicar ahora, que también permite publicar los `scheduled` futuros sin esperar al cron. Las programaciones antiguas inválidas no se publican. La recuperación de una entrada histórica puede añadir una publicación al artículo nuevo del día.

Los relacionados se calculan sobre hasta cuatro artículos públicos recientes del mismo hub. Se revalidan artículos, portada, hubs, sitemap, RSS y `llms.txt`. Archivar un artículo también lo excluye de las consultas públicas y de relacionados.

La ausencia de referencias permite publicar un análisis de contexto, identificado como no verificado, nunca una noticia confirmada. La ejecución diaria sigue dependiendo de Firebase, Gemini, cuota y contenido válido: no puede garantizarse una publicación ante una caída del proveedor o un control estructural fallido. No se repite contenido ni se inventan datos para cubrir una fecha.

El enlazado contextual dentro de párrafos y su auditoría avanzada quedan pendientes. No se insertan enlaces inventados por la IA.

## 6. Medición

`GET /api/cron/measure` importa Search Console con tres días de margen y una ventana de siete días. Procesa lotes de 1.000 filas y guarda cursor para continuar si quedan datos. Las métricas se sobrescriben idempotentemente por página y fecha, no se suman en cada reintento.

La difusión social, la analítica de visitas y la poda automática no están activadas ni se simulan.

# Pipeline editorial

Vercel ejecuta `/api/cron/daily` a partir de las 04:20 UTC. La ruta autentica antes de trabajar y encadena descubrimiento, generación y publicación en orden, reportando cada etapa a `bots-monitor`. Las rutas de cada etapa se conservan para operaciones manuales, pero ya no son cron independientes. La tarea diaria dispone de `maxDuration=120`; el plan de alojamiento debe admitir esa duración.

## 1. Descubrimiento

`GET /api/cron/discover`, autenticado con `CRON_SECRET`, consulta en paralelo RSS de NASA, Agencia SINC y Google News sobre tecnología. Solo acepta titulares recientes, con fecha válida y URL permitida. Persiste candidatos y evita títulos muy similares a páginas no archivadas.

Se prioriza el candidato más reciente y se añade otra fuente relacionada si existe. No hacen falta dos documentos. Los titulares de Google News son señales temáticas, no material original verificado. Si no se puede descargar el texto, el tema se encola sin fuentes. Si no hay candidatos, se prepara un brief de futuro rotando entre los hubs y dejando que el modelo elija un avance concreto y novedoso.

`site_settings/daily_discovery` reserva una selección por día UTC dentro de la misma transacción de encolado. Los reintentos o cron concurrentes no crean varios trabajos diarios. La generación manual no utiliza esta reserva.

La descarga no sigue redirecciones y está acotada a 10 segundos y 512 KB por documento. Los errores se devuelven por fuente y no hacen pasar contenido vacío por material verificado. Antes de activar más dominios hay que revisar permisos de uso, condiciones y límites de acceso.

## 2. Cola y brief

El título normalizado fija el slug desde el principio. El hash del slug identifica un documento único en `generation_jobs`; una transacción impide encolarlo dos veces. El payload incluye texto recuperado, URLs y fecha real de consulta. No se envían secretos ni datos personales a Gemini.

La generación manual usa el mismo flujo: `npm run generate -- --title ... --topic ... --source ... --source ...`. Los temas iniciales son ciencia, tecnología y espacio; son una configuración inicial, no una decisión editorial definitiva.

## 3. Generación

`GET /api/cron/generate` reclama un único trabajo mediante una transacción de Firestore. La reclamación lleva token y caduca a los diez minutos. Un worker recuperado recibe un token diferente, por lo que una ejecución antigua no puede completar su transacción.

La reserva de cuota se serializa sobre `site_settings/ai_budget` en una transacción que también crea el registro de uso. Cuenta todos los intentos antes de llamar a Gemini: por defecto, dos solicitudes por minuto y diez por día UTC. Estos valores **no describen las cuotas comerciales de Google**: deben ajustarse a las del proyecto real.

Si no hay cuota, se difiere el trabajo sin consumir un intento. Los errores reintentan con espera exponencial hasta tres intentos. El proveedor dispone de un timeout de 45 segundos y exige una respuesta completa, JSON válido y contrato Zod correcto.

## 4. Calidad y revisión

Controles actuales:

- Contrato completo y límites de cada campo.
- Tres secciones y 350 palabras como mínimo.
- Fuentes opcionales; cualquier cita incluida debe corresponder a material recuperado. Las secciones sin evidencias usan una lista de citas vacía.
- Duplicidad léxica del título respecto al catálogo consultado.
- Indicador del modelo y términos sensibles en texto, FAQ, entidades y temas sugeridos.

No se comprueba semánticamente que cada cita sostenga todas las afirmaciones. **Los artículos aptos se guardan en `scheduled` automáticamente; los demás, en `review`.** Texto, fuentes, controles, versión, slug y finalización del trabajo se guardan en una única transacción. La programación automática no rellena `last_reviewed_at` ni `reviewed_by`.

Para revisar contenido sensible, la administración exige leer el artículo y consignar revisor. La aprobación vuelve a exigir en una transacción los controles de esquema, estructura, fuentes y duplicidad. Solo el control de sensibilidad puede fallar porque la aprobación es humana y explícita. Los demás controles no se pueden saltar desde el panel.

## 5. Publicación

`GET /api/cron/publish` publica a las 04:20 UTC como máximo una página por día UTC, verificando de nuevo todos los controles para las automáticas y la revisión explícita para las manuales. Examina hasta cinco programadas vencidas y devuelve a revisión las que dejan de ser aptas. `site_settings/daily_publication` reserva la publicación en la misma transacción: reintentar o ejecutar varios cron no publica otra página ese día. Conserva la primera fecha pública y deja el resto de páginas programadas para días siguientes.

Los relacionados se calculan sobre hasta cuatro artículos públicos recientes del mismo hub. Se revalidan artículos, portada, hubs, sitemap, RSS y `llms.txt`. Archivar un artículo también lo excluye de las consultas públicas y de relacionados.

La ausencia de fuentes ya no impide publicar. La ejecución diaria sigue dependiendo de Firebase, Gemini, cuota y contenido válido: no puede garantizarse una publicación ante una caída del proveedor o un control estructural fallido. No se repite contenido ni se inventan datos para cubrir una fecha.

El enlazado contextual dentro de párrafos y su auditoría avanzada quedan pendientes. No se insertan enlaces inventados por la IA.

## 6. Medición

`GET /api/cron/measure` importa Search Console con tres días de margen y una ventana de siete días. Procesa lotes de 1.000 filas y guarda cursor para continuar si quedan datos. Las métricas se sobrescriben idempotentemente por página y fecha, no se suman en cada reintento.

La difusión social, la analítica de visitas y la poda automática no están activadas ni se simulan.

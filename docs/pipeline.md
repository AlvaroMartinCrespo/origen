# Pipeline editorial

## 1. Descubrimiento

`GET /api/cron/discover`, autenticado con `CRON_SECRET`, consulta los RSS configurados de NASA y Agencia SINC. Solo acepta titulares recientes, con fecha válida y URL permitida. Persiste candidatos y evita títulos muy similares a páginas no archivadas.

Se buscan dos documentos distintos y del mismo hub, con afinidad léxica configurable. Si no existen, devuelve `awaiting-related-sources` sin gastar cuota de IA. La afinidad léxica es solo una heurística: dos documentos parecidos no garantizan la misma intención ni independencia editorial.

La descarga no sigue redirecciones y está acotada a 10 segundos y 512 KB por documento. Los errores se devuelven por fuente y no hacen pasar contenido vacío por material verificado. Antes de activar más dominios hay que revisar permisos de uso, condiciones y límites de acceso.

## 2. Cola y brief

El título normalizado fija el slug desde el principio. `generation_jobs.dedupe_key` impide encolar dos veces el mismo slug. El payload incluye texto recuperado, URLs y fecha real de consulta. No se envían secretos ni datos personales a Gemini.

La generación manual usa el mismo flujo: `npm run generate -- --title ... --topic ... --source ... --source ...`. Los temas iniciales son ciencia, tecnología y espacio; son una configuración inicial, no una decisión editorial definitiva.

## 3. Generación

`GET /api/cron/generate` reclama un único trabajo mediante `FOR UPDATE SKIP LOCKED`. La reclamación lleva token y caduca a los diez minutos. Un worker recuperado recibe un token diferente, por lo que una ejecución antigua no puede completar su transacción.

La reserva de cuota se serializa con un bloqueo transaccional. Cuenta todos los intentos antes de llamar a Gemini: por defecto, dos solicitudes por minuto y diez por día UTC. Estos valores **no describen las cuotas comerciales de Google**: deben ajustarse a las del proyecto real.

Si no hay cuota, se difiere el trabajo sin consumir un intento. Los errores reintentan con espera exponencial hasta tres intentos. El proveedor dispone de un timeout de 45 segundos y exige una respuesta completa, JSON válido y contrato Zod correcto.

## 4. Calidad y revisión

Controles actuales:

- Contrato completo y límites de cada campo.
- Tres secciones y 350 palabras como mínimo.
- Dos URLs con material recuperado y citas de fuentes conocidas en cada sección.
- Duplicidad léxica del título respecto al catálogo consultado.
- Indicador del modelo y términos sensibles en texto, FAQ, entidades y temas sugeridos.

No se comprueba semánticamente que cada cita sostenga todas las afirmaciones. **Todos los artículos se guardan en `review`, incluso con puntuación alta.** Texto, fuentes, controles, revisión y finalización del trabajo se guardan en una única transacción.

La administración exige leer el artículo y consignar revisor. La aprobación vuelve a exigir en SQL los controles de esquema, estructura, fuentes y duplicidad. El control de sensibilidad puede fallar porque la aprobación es humana y explícita. Los demás controles no se pueden saltar desde el panel.

## 5. Publicación

La aprobación cambia a `scheduled`. `GET /api/cron/publish` publica hasta cinco páginas cuya fecha ya ha llegado y que tienen revisión registrada. Conserva la primera fecha de publicación y renueva la modificación real.

Registra hasta cuatro conexiones relacionadas con páginas ya publicadas del mismo hub y sus conexiones inversas. Revalida artículos, portada, hubs y sitemap. La interfaz resuelve los enlaces persistidos y vuelve a comprobar que sus destinos sigan publicados.

El enlazado contextual dentro de párrafos y su auditoría avanzada quedan pendientes. No se insertan enlaces inventados por la IA.

## 6. Medición

`GET /api/cron/measure` importa Search Console con tres días de margen y una ventana de siete días. Procesa lotes de 1.000 filas y guarda cursor para continuar si quedan datos. Las métricas se sobrescriben idempotentemente por página y fecha, no se suman en cada reintento.

La difusión social, la analítica de visitas y la poda automática no están activadas ni se simulan.

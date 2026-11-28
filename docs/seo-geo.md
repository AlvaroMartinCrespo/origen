# SEO y GEO

## Renderizado y URLs

- Portada y hubs con HTML de servidor y paginación mediante enlaces reales.
- Artículos estáticos bajo demanda, revalidables cada 300 segundos y tras publicar o archivar.
- Una intención por página; slug fijado desde la cola, independiente de futuros cambios de título.
- Páginas inexistentes o privadas resueltas con `notFound()`; no se muestran borradores a robots.
- Canonical absoluto construido desde `NEXT_PUBLIC_SITE_URL`, nunca desde una cabecera `Host` no confiable.
- Paginación con canonical propio para evitar canonizar todas las páginas hacia la primera.
- Título con marca, meta descripción, Open Graph y Twitter Card; imagen social editorial pendiente.

## Rastreo

La indexación está **desactivada por defecto**. `INDEXING_ENABLED=true` solo entra en vigor fuera de localhost y fuera de Vercel Preview. Después de cambiarlo se debe volver a desplegar, ya que las rutas de metadatos pueden prerenderizarse durante la compilación.

Cuando se autoriza la indexación, `/robots.txt` permite los rastreadores en general y excluye `/api/`. La administración y APIs incluyen `X-Robots-Tag: noindex`. Esto no es un control de acceso: las rutas privadas exigen autenticación además de excluirse de búsqueda.

`/sitemap.xml` solo enumera artículos publicados y hubs con contenido. Usa `updated_at` real en los artículos y no inventa fechas de modificación para páginas editoriales. Con la indexación desactivada devuelve un sitemap vacío.

El sitemap todavía es único; se debe dividir antes de llegar al límite de 50.000 URLs o de tamaño. Ni el sitemap ni Search Console garantizan indexación o posición.

## Contenido extraíble

- Un H1 por vista, seguido de encabezados H2/H3 según el contenido real.
- Respuesta resumida al principio de cada artículo.
- Fuentes enlazadas por sección y al final, con fecha real de consulta.
- Publicación, modificación y revisión humana claramente diferenciadas.
- Transparencia sobre generación con IA y sus limitaciones.
- JSON-LD `Article` y `BreadcrumbList`; `FAQPage` únicamente cuando se muestran esas mismas preguntas y respuestas.
- Organización con `sameAs` solo para perfiles reales configurados. No se atribuye el contenido a un autor humano inexistente.
- JSON-LD serializado escapando caracteres que permitirían cerrar una etiqueta `script`.

`/llms.txt` resume secciones y política editorial. Es una ayuda de descubrimiento, no un estándar que obligue a ningún asistente a leer o citar el sitio. Permitir bots tampoco garantiza citas GEO ni rich results.

## Antes de indexar

1. Dominio definitivo y HTTPS.
2. Responsable editorial identificable y canal de correcciones real en Sobre Origen.
3. Fuentes autorizadas y contenido revisado que aporte valor propio.
4. Prueba real de canonical, sitemap y JSON-LD en el despliegue.
5. Verificar propiedad de Search Console y enviar el sitemap.
6. Medir Core Web Vitals y accesibilidad con contenido real; no dar por buenos los resultados de una portada vacía.

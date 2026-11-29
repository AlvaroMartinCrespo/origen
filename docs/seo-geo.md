# SEO y GEO

## Renderizado y URLs

- Portada y hubs con HTML de servidor y paginación mediante enlaces reales.
- Artículos conocidos prerenderizados y nuevos artículos estáticos bajo demanda, revalidables cada 300 segundos y tras publicar o archivar.
- Una intención por página; slug fijado desde la cola, independiente de futuros cambios de título.
- Páginas inexistentes o privadas resueltas con `notFound()`; no se muestran borradores a robots.
- Canonical absoluto construido desde `NEXT_PUBLIC_SITE_URL`, nunca desde una cabecera `Host` no confiable.
- Paginación con canonical propio para evitar canonizar todas las páginas hacia la primera.
- Título con marca y descripción propios en portada, hubs, política editorial y artículos; la paginación también tiene título, descripción y canonical propios.
- Open Graph y Twitter `summary_large_image` con portada local de 1200x630, texto alternativo y fechas reales en artículos. La portada es una imagen genérica de marca, no una fotografía del hecho narrado.
- El prompt solicita descripciones únicas de 140-160 caracteres y el esquema de generación exige ese rango; se conserva la lectura de artículos anteriores compatibles con el contrato persistido.
- `metadataBase`, identidad editorial, autores organizativos, keywords, viewport, colores claro/oscuro e iconos se configuran globalmente. No se inventan cuentas sociales ni autores humanos.

## Rastreo

La indexación está **desactivada por defecto**. `INDEXING_ENABLED=true` solo entra en vigor fuera de localhost y fuera de Vercel Preview. Después de cambiarlo se debe volver a desplegar, ya que las rutas de metadatos pueden prerenderizarse durante la compilación.

Cuando se autoriza la indexación, `/robots.txt` permite los rastreadores en general y excluye `/api/` y `/admin`. La administración lleva `noindex, nofollow` explícito; administración y APIs incluyen además `X-Robots-Tag`. Los 404 no se indexan. Esto no es un control de acceso: las rutas privadas exigen autenticación además de excluirse de búsqueda.

`/sitemap.xml` solo enumera artículos publicados y hubs con contenido, además de portada y política editorial. Usa `updated_at` real en los artículos, frecuencias, prioridades e imagen local, y no inventa fechas de modificación para páginas editoriales. Con la indexación desactivada devuelve un sitemap vacío. La imagen del sitemap no tiene parámetros; no se necesita el workaround de escape de imágenes externas de la guía.

El sitemap todavía es único; se debe dividir antes de llegar al límite de 50.000 URLs o de tamaño. Ni el sitemap ni Search Console garantizan indexación o posición.

## Contenido extraíble

- Un H1 por vista, seguido de encabezados H2/H3 según el contenido real.
- Respuesta resumida al principio de cada artículo.
- Fuentes enlazadas por sección y al final, con fecha real de consulta.
- Publicación, modificación y revisión humana claramente diferenciadas.
- Transparencia sobre generación con IA y sus limitaciones.
- Grafo global `Organization` + `WebSite`, relacionados mediante `@id`.
- `CollectionPage` + `ItemList` con los artículos visibles en portada y hubs; `AboutPage` para la política editorial de la organización.
- JSON-LD `Article`, con cuerpo en texto plano, temas, imagen y fechas reales, y `BreadcrumbList`; `FAQPage` únicamente cuando se muestran esas mismas preguntas y respuestas.
- Migas visibles y estructuradas en artículos, hubs y política editorial. Se conservan los enlaces temáticos, paginación y artículos relacionados existentes.
- Organización con `sameAs` solo para perfiles reales configurados. No se atribuye el contenido a un autor humano inexistente.
- JSON-LD serializado escapando caracteres que permitirían cerrar una etiqueta `script`.

`/llms.txt` resume secciones, política editorial y el último lote de publicaciones reales con descripción y fechas; enlaza RSS y sitemap. Es una ayuda de descubrimiento, no un estándar que obligue a ningún asistente a leer o citar el sitio. Permitir bots tampoco garantiza citas GEO ni rich results.

## Sindicacion, imagenes y cabeceras

- `/feed.xml` ofrece RSS 2.0 del último lote publicado, enlazado desde los metadatos de todas las páginas públicas. Escapa texto, categorías y URLs XML y conserva las fechas originales. Un catálogo vacío no inventa fechas.
- Publicar, archivar o revalidar invalida también RSS y `llms.txt`, además del sitemap y las páginas dependientes.
- `/manifest.webmanifest` declara identidad, idioma e iconos PNG reales de 192 y 512 píxeles. Es identidad PWA básica, no soporte offline.
- La portada social deriva de `public/images/origen-aurora.jpg`, cuya procedencia se documenta en el archivo JSON vecino. El icono vectorial local tiene variantes PNG de 16, 32, 180, 192 y 512 píxeles.
- La fotografía visible actual es un fondo decorativo SCSS, no una imagen informativa de un artículo. El modelo de artículos todavía no incluye imágenes: no se añaden fotografías ni créditos ficticios. Cualquier futura imagen informativa debe usar `next/image`, dimensiones o `sizes`, `alt` descriptivo y crédito real cuando corresponda.
- `next/image` tiene AVIF/WebP y caché de un día configurados. No se autorizan dominios remotos hasta que exista una fuente real de imágenes.
- Cabeceras globales `nosniff`, política de referencia, bloqueo de frames y permisos restringidos; sin `X-Powered-By`. Los assets públicos sin hash se cachean un día con revalidación, no un año `immutable`, para no congelar sustituciones con el mismo nombre. Next gestiona sus assets con hash.
- El sitio solo tiene contenido en español. No se inventan versiones traducidas ni enlaces `hreflang` hacia páginas de otro idioma inexistentes.

## Antes de indexar

1. Dominio definitivo y HTTPS.
2. Responsable editorial identificable y canal de correcciones real en Sobre Origen.
3. Fuentes autorizadas y contenido revisado que aporte valor propio.
4. Prueba real de canonical, sitemap y JSON-LD en el despliegue.
5. Configurar `GOOGLE_SITE_VERIFICATION` y `BING_SITE_VERIFICATION` con los códigos públicos de propiedad, volver a desplegar y completar la verificación en Google Search Console y Bing Webmaster Tools. Son distintos de las credenciales privadas de la API de medición. Enviar `/sitemap.xml` manualmente.
6. Medir Core Web Vitals y accesibilidad con contenido real; no dar por buenos los resultados de una portada vacía.
7. Validar las URLs públicas de cada tipo de página en [Rich Results Test](https://search.google.com/test/rich-results) y [Schema Markup Validator](https://validator.schema.org/). Las pruebas locales comprueban grafos y serialización, pero no sustituyen esa validación externa. Revisar periódicamente cobertura y exclusiones en Search Console.

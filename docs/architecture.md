# Arquitectura

## Fronteras

```text
RSS / fuentes autorizadas
	-> discovery -> jobs -> generation -> AIProvider
						 -> quality -> review
Administrador -> aprobacion -> scheduled
Cron publish -> published -> page_links -> revalidacion
Supabase / RLS -> publishing -> Next.js SSR / ISR -> lectores y robots
Search Console -> analytics -> metrics_daily -> administracion
```

- `app/`: renderizado, metadatos de ruta y adaptadores HTTP. Las acciones administrativas autentican antes de invocar operaciones privadas.
- `modules/discovery`: RSS, selección de documentos relacionados y extracción de texto con Cheerio. Recuperación con lista de dominios permitidos, TLS, límite de bytes y timeout.
- `modules/generation`: brief explícito con intención, preguntas, fuentes recuperadas y títulos existentes.
- `providers/ai`: interfaz independiente del proveedor. Gemini devuelve JSON validado con Zod.
- `modules/quality`: estructura, mínimo de palabras, citas recuperadas, duplicidad léxica y sensibilidad.
- `modules/jobs`: cola persistida, reserva atómica de cuota, reintentos exponenciales y tokens de reclamación.
- `modules/publishing`: catálogo público paginado, datos de revisión y publicación de lotes aprobados. Los consumidores importan únicamente su `index.ts`.
- `modules/linking`: selección de lecturas afines. La base registra enlaces relacionados en ambos sentidos al publicar; los destinos se vuelven a filtrar por RLS.
- `modules/seo`: canonical, metadatos, JSON-LD y serialización segura.
- `modules/analytics`: cuenta de servicio OAuth y lotes paginados de Search Console.
- `modules/social`: reservado para adaptadores cuando se decidan las redes. No hay publicación automática social implementada.

## Servidor y cliente

El catálogo y los artículos se renderizan en servidor. Los artículos se generan estáticamente bajo demanda, con revalidación de 300 segundos. La portada y los hubs aceptan paginación mediante query string y usan SSR. La publicación y el archivado invalidan las rutas afectadas. La navegación del contenido no depende de JavaScript cliente.

Las consultas públicas usan la clave anónima y RLS, no la clave de servicio. Los módulos de acceso privilegiado incorporan `server-only`. El script manual utiliza explícitamente la condición `react-server` para reutilizar esos módulos en Node.

## Configuración

Todas las variables se leen y validan en `src/lib/env.ts`. Los servicios son opcionales para poder inspeccionar una instalación vacía, pero sus operaciones exigen las credenciales correspondientes y fallan de forma explícita si faltan.

Los estilos se centralizan en SCSS con variables CSS. No se han añadido frameworks visuales, estilos en línea ni componentes que dependan de un proveedor externo para mostrar la interfaz.

## Límites actuales

No hay comprobación automática de la veracidad de cada afirmación, búsqueda semántica, editor visual, difusión social ni poda automática. Las búsquedas de duplicados examinan las últimas 500 páginas no archivadas; el sitemap recorre el catálogo en lotes de 500, pero aún no se divide en varios archivos al superar 50.000 URLs. Consultar `progress.md` antes de escalar.

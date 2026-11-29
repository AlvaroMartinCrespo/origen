# Arquitectura

## Fronteras

```text
Cron diario / boton Crear publicacion
    -> discovery -> jobs -> generation -> AIProvider
    -> validacion tecnica y controles editoriales -> published -> revalidacion
Cron publish / Publicar ahora -> recuperacion de entradas historicas
Firestore / Admin SDK -> publishing -> Next.js SSR / ISR -> lectores y robots
Search Console -> analytics -> metrics_daily -> administracion
```

- `app/`: renderizado, metadatos de ruta y adaptadores HTTP. Las acciones administrativas autentican antes de invocar operaciones privadas.
- `modules/discovery`: Reserva solicitudes editoriales sin buscar noticias. Las fuentes explícitas del CLI se recuperan con lista de dominios permitidos, TLS, límite de bytes y timeout.
- `modules/generation`: brief explícito con intención, preguntas, fuentes recuperadas y títulos existentes.
- `providers/ai`: interfaz independiente del proveedor. Gemini devuelve JSON validado con Zod.
- `modules/quality`: estructura, mínimo de palabras, citas recuperadas, duplicidad léxica y sensibilidad.
- `modules/jobs`: cola persistida, reserva atómica de cuota, reintentos exponenciales y tokens de reclamación. `storage.ts` concentra las transacciones de Firestore.
- `modules/publishing`: catálogo público paginado, datos editoriales y recuperación de programaciones antiguas. Los consumidores importan únicamente su `index.ts`.
- `modules/linking`: selección de lecturas afines a partir de artículos publicados del mismo tema. No se persisten aristas ni se incluyen borradores o fechas futuras.
- `modules/seo`: canonical, metadatos, JSON-LD y serialización segura.
- `modules/analytics`: cuenta de servicio OAuth y lotes paginados de Search Console.
- `modules/social`: reservado para adaptadores cuando se decidan las redes. No hay publicación automática social implementada.

## Servidor y cliente

El catálogo y los artículos se renderizan en servidor. Los artículos se generan estáticamente bajo demanda, con revalidación de 300 segundos. La portada y los hubs aceptan paginación mediante query string y usan SSR. La publicación y el archivado invalidan las rutas afectadas. La navegación del contenido no depende de JavaScript cliente.

Todo el acceso a Firestore ocurre en servidor con Firebase Admin. Sus credenciales no llegan al navegador. Las reglas deniegan todo acceso directo de clientes; Firebase Admin las omite, por lo que las consultas públicas filtran explícitamente estado y fecha antes de exponer datos. Los módulos de acceso incorporan `server-only`. El script manual utiliza explícitamente la condición `react-server` para reutilizarlos en Node.

## Configuración

Todas las variables se leen y validan en `src/lib/env.ts`. Los servicios son opcionales para poder inspeccionar una instalación vacía, pero sus operaciones exigen las credenciales correspondientes y fallan de forma explícita si faltan.

Los estilos se centralizan en SCSS con variables CSS. No se han añadido frameworks visuales, estilos en línea ni componentes que dependan de un proveedor externo para mostrar la interfaz.

## Límites actuales

No hay comprobación automática de la veracidad de cada afirmación, búsqueda semántica, editor visual, difusión social ni poda automática. La deduplicación examina las últimas 500 páginas y excluye las archivadas; el sitemap recorre el catálogo con cursores en lotes de 500, pero aún no se divide al superar 50.000 URLs. La paginación numérica usa offsets que aumentan lecturas y coste en páginas lejanas. Consultar `progress.md` antes de escalar.

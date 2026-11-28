# Origen

Publicación de contenido con IA, fuentes visibles y navegación temática. Next.js App Router, TypeScript estricto, Supabase y un adaptador Gemini intercambiable.

**Estado:** núcleo funcional local, catálogo inicialmente vacío y publicación sujeta a aprobación humana. No está desplegado ni se han conectado cuentas externas. El detalle de lo terminado y pendiente está en [docs/progress.md](docs/progress.md).

## Arranque local

Requisitos: Node.js 22.13 o superior y npm 10. Las dependencias y la caché se instalan dentro de este proyecto, nunca globalmente:

```sh
NODE_USE_SYSTEM_CA=1 npm --userconfig=/dev/null --globalconfig=/tmp/origen-empty-npmrc --registry=https://registry.npmjs.org --cache="$PWD/node_modules/.cache/npm" install --no-audit --no-fund
npm run dev
```

Abrir <http://127.0.0.1:3000>. Sin credenciales se pueden recorrer la portada, los hubs y la política editorial. No se simulan artículos ni se ocultan errores de conexión cuando la base de datos sí está configurada.

El lockfile es reproducible y solo referencia el registro público. No se cambia la configuración global de npm. `NODE_USE_SYSTEM_CA=1` utiliza los certificados de confianza del sistema, sin desactivar TLS.

## Conectar servicios

1. Configurar en `.env.local` las variables documentadas en [.env.example](.env.example). Nunca versionar este archivo.
2. Ejecutar [la migración inicial](supabase/migrations/0001_initial.sql) y después [el seed](supabase/seed.sql) en un proyecto Supabase propio, usando su SQL Editor o el flujo de migraciones de Supabase.
3. Añadir URL y clave pública de Supabase, la clave de servicio exclusiva del servidor y una clave Gemini. Verificar que `GEMINI_MODEL` esté disponible y revisar sus cuotas vigentes.
4. Generar secretos independientes de al menos 32 caracteres para administración, cron y revalidación. No introducirlos en el código ni compartirlos por chat.
5. Mantener `INDEXING_ENABLED=false` hasta tener dominio, responsable editorial, contacto y fuentes autorizadas.

## Generar y publicar

```sh
npm run generate -- --title 'Un tema concreto y verificable' --topic espacio --source https://www.nasa.gov/ruta-real/ --source https://www.esa.int/ruta-real/
```

Las URLs anteriores son ejemplos de sintaxis: deben sustituirse por documentos reales, relacionados y permitidos. El comando recupera fuentes, encola el tema y ejecuta un trabajo pendiente. Si hay trabajos anteriores, puede procesar uno de ellos primero. Nunca publica directamente.

En `/admin`, acceder con `ADMIN_SECRET`, abrir el artículo, leer texto y fuentes y aprobarlo indicando quién lo ha revisado. Los controles fallidos de estructura, fuentes o duplicidad bloquean la aprobación. Después, el cron de publicación cambia el estado a `published`. Ver [operaciones](docs/operations.md).

## Calidad

```sh
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
```

Vitest incluye PostgreSQL embebido para probar la migración, RLS, cuotas, reclamaciones de trabajos y publicación transaccional sin credenciales. GitHub Actions ejecuta estas comprobaciones en cada PR.

## Organización

- [Arquitectura](docs/architecture.md): fronteras y responsabilidades.
- [Pipeline](docs/pipeline.md): descubrimiento, generación, revisión y publicación.
- [Modelo de datos](docs/data-model.md): tablas, seguridad y transacciones.
- [SEO y GEO](docs/seo-geo.md): renderizado, rastreo y contenido extraíble.
- [Prompts](docs/prompts.md): versión del contrato editorial.
- [Plan original](docs/origen_proyecto.md): visión completa, sin modificar.

Los estilos viven exclusivamente en [src/app/globals.scss](src/app/globals.scss), con variables de color y tipografía al principio. Identidad, redes y dominio se gestionan en [src/config/site.ts](src/config/site.ts); los límites y temas, en [src/config/pipeline.ts](src/config/pipeline.ts).

# Origen

Publicación de contenido con IA, fuentes visibles y navegación temática. Next.js App Router, TypeScript estricto, Cloud Firestore y un adaptador Gemini intercambiable.

**Estado:** publicación automática diaria de artículos que superan los controles de calidad; los temas sensibles requieren revisión humana. Pipeline validado con el emulador oficial de Firestore, sin modificar servicios reales. El despliegue y las credenciales de producción se configuran aparte. El detalle está en [docs/progress.md](docs/progress.md).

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
2. Crear Cloud Firestore en modo producción con identificador `(default)`. Desplegar las reglas e índices de [firebase.json](firebase.json): `npx firebase-tools deploy --only firestore --project TU_PROJECT_ID`. Esperar a que los índices estén listos; no hacen falta tablas, SQL ni seed.
3. Configurar `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` y `FIREBASE_PRIVATE_KEY` desde una cuenta de servicio de Firebase Admin, además de `GEMINI_API_KEY`. La clave privada debe incluir el PEM completo y sus saltos de línea, reales o como `\n`. Nunca usar prefijo `NEXT_PUBLIC_` para estas credenciales. Verificar modelo y cuotas vigentes de Gemini.
4. Generar secretos independientes de al menos 32 caracteres para administración, cron y revalidación. No introducirlos en el código ni compartirlos por chat.
5. Mantener `INDEXING_ENABLED=false` hasta tener dominio, responsable editorial, contacto y fuentes autorizadas.

## SEO y monitorizacion

El sitio incluye metadatos y tarjetas sociales por pagina, JSON-LD, iconos,
`/manifest.webmanifest`, `/feed.xml`, `/sitemap.xml`, `/robots.txt` y `/llms.txt`.
Configurar `NEXT_PUBLIC_SITE_URL` con el dominio definitivo. Los codigos publicos
`GOOGLE_SITE_VERIFICATION` y `BING_SITE_VERIFICATION` permiten verificar la propiedad;
el envio del sitemap y la validacion externa siguen siendo pasos manuales.
Ver [SEO y GEO](docs/seo-geo.md).

Para activar `bots-monitor`, configurar `BOTS_MONITOR_URL`, `BOTS_SHARED_KEY` y,
opcionalmente, `BOT_NAME` en `.env.local` y en el hosting, y volver a desplegar.
No se han incluido claves reales. El nombre por defecto es `origen`: cambiarlo crea
otro bot. La primera ejecucion autenticada lo registra automaticamente.

Se reportan descubrimiento, generacion, publicacion, medicion, aprobacion,
archivado, revalidacion y generacion manual. Los reportes se esperan, tienen timeout
de cinco segundos y no interrumpen la aplicacion si el monitor falla. No se envian
payloads, nombres de revisores ni errores internos; solo estados y contadores.
Los cron diarios ya cuentan como heartbeat, sin procesos persistentes ni `setInterval`.
Ver [operaciones](docs/operations.md#bots-monitor).

## Generar y publicar

```sh
npm run generate -- --title 'Un tema concreto y verificable' --topic espacio --source https://www.nasa.gov/ruta-real/ --source https://www.esa.int/ruta-real/
```

Las URLs anteriores son ejemplos de sintaxis: deben sustituirse por documentos reales, relacionados y permitidos. El comando recupera fuentes, encola el tema y ejecuta un trabajo pendiente. Si hay trabajos anteriores, puede procesar uno de ellos primero. Nunca publica directamente.

La tarea diaria de Vercel, `/api/cron/daily`, arranca a partir de las 04:20 UTC (con una segunda oportunidad a las 12:20 UTC en `/api/cron/daily-retry`) y comparte con Crear publicación el flujo editorial. Gemini genera texto estructurado en una llamada, **sin Google Search, RSS ni grounding**. El calendario rota veinte ámbitos y seis enfoques, consulta los títulos y resúmenes recientes y reintenta los análisis autónomos demasiado parecidos. Sin fuentes, los artículos son análisis de contexto, no noticias verificadas. Configura `GEMINI_MODEL=gemini-3.5-flash-lite` y comprueba la cuota de texto de tu proyecto. `GEMINI_PUBLIC_GROUNDING_AUTHORIZED` ya no se utiliza. Ver [Pipeline](docs/pipeline.md).

La firma visible y el SEO identifican a **Álvaro Martín Crespo** como autor. En la firma el nombre enlaza (en pestaña nueva, con icono de flecha) a `author.profileUrl` (`https://devalvaro.vercel.app/about`), que también es `Person.url`, la URL de autor en los metadatos y `article:author` de Open Graph. En `src/config/site.ts`, `author.image` admite la ruta local de tu retrato dentro de `public` y `author.social` los perfiles reales `{ name, url }`. Hasta recibir esos datos se muestran iniciales y no se crean enlaces ficticios. El mismo perfil alimenta `Person.sameAs` y la imagen del autor. El comando manual admite omitir `--source` para análisis sin fuentes.

En `/admin`, Crear publicación genera y publica directamente sin pedir aprobación ni revisor. El cron diario utiliza el mismo flujo de publicación directa. Los artículos antiguos `scheduled` o `review` conservan Publicar ahora. El contenido y las citas deben ser válidos y se comprueban duplicados; los demás controles editoriales quedan como avisos. Ver [operaciones](docs/operations.md).

## Calidad

```sh
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
```

`npm test` ejecuta las pruebas unitarias y omite la suite de Firestore cuando no hay emulador. Para ejecutar la integración real sin credenciales de producción:

```sh
npx firebase-tools emulators:exec --only firestore --project demo-origen-tests "npm run test:firebase"
```

La CLI requiere una versión compatible de Java. La integración usa un proyecto `demo-` y verifica reclamaciones concurrentes, cuotas, publicación idempotente, privacidad, descubrimiento y métricas. El emulador no valida los índices compuestos de producción: deben desplegarse y comprobarse en el proyecto real.

## Organización

- [Arquitectura](docs/architecture.md): fronteras y responsabilidades.
- [Pipeline](docs/pipeline.md): descubrimiento, generación, revisión y publicación.
- [Modelo de datos](docs/data-model.md): colecciones, seguridad y transacciones.
- [SEO y GEO](docs/seo-geo.md): renderizado, rastreo y contenido extraíble.
- [Prompts](docs/prompts.md): versión del contrato editorial.
- [Plan original](docs/origen_proyecto.md): visión completa, sin modificar.

Los estilos viven exclusivamente en [src/app/globals.scss](src/app/globals.scss), con variables de color y tipografía al principio. Identidad, redes y dominio se gestionan en [src/config/site.ts](src/config/site.ts); los límites y temas, en [src/config/pipeline.ts](src/config/pipeline.ts).

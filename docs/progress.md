# Avance y siguientes iteraciones

Este registro distingue código existente, comprobaciones locales e integraciones pendientes. El documento original de proyecto se conserva sin alterar.

## Fase 0: cimientos

- [x] Next.js, TypeScript estricto, ESLint, Prettier, dependencias locales y lockfile público.
- [x] Módulos de dominio, configuración centralizada y estilos exclusivamente SCSS.
- [x] Firebase Admin y Firestore como persistencia activa; reglas cerradas e índices versionados. SQL anterior conservado solo como histórico.
- [x] Pruebas con el emulador oficial de Firestore y comprobaciones locales de lint, formato, tipos, tests y build.
- [x] README, arquitectura, operaciones, modelo y ADR.
- [ ] Desplegar reglas/índices en Firebase real y verificar los permisos de la cuenta de servicio.
- [ ] Desplegar Vercel, conectar dominio y comprobar seguridad de producción.

## Fase 1: núcleo manual

- [x] Portada paginada, artículo, hubs, fuentes y política editorial.
- [x] Interfaz AIProvider, adaptador Gemini y comando manual con recuperación de fuentes.
- [x] Contrato Zod y JSON-LD con escape seguro.
- [x] Canonical, metadatos, robots, sitemap, llms.txt y fechas reales.
- [x] Configuración de redes para pie y sameAs sin perfiles ficticios.
- [ ] Conectar credenciales y generar/revisar/publicar una página real de extremo a extremo.
- [x] Identificar a Alvaro Martin Crespo como autor y responsable editorial en la firma y el SEO.
- [ ] Recibir retrato real, perfiles sociales y canal público de correcciones.
- [ ] Validar rich results, rendimiento y Core Web Vitals con contenido real.

## Fase 2: automatización

- [x] RSS de NASA, Agencia SINC y Google News; candidatos recientes y respaldo de análisis de futuro sin fuentes obligatorias.
- [x] Deduplicación léxica, prioridad por actualidad y brief estructurado.
- [x] Cola con idempotencia, cuota atómica, reintentos, recuperación y fencing de workers.
- [x] Calidad obligatoria, programación automática de contenido apto y revisión humana de temas sensibles.
- [x] Programación y publicación transaccional con revalidación.
- [x] Relacionados por tema calculados sobre destinos publicados.
- [ ] Añadir Google Trends y eventos de Wikipedia tras acordar alcance y condiciones de acceso.
- [ ] Duplicidad semántica y deduplicación sobre todo el catálogo, no solo las últimas 500 páginas.
- [ ] Enlaces contextuales naturales en párrafos y auditoría de red a escala.
- [ ] Editor con revisiones atómicas para corregir páginas sin operar directamente en base de datos.
- [x] Pipeline automático validado en Firestore Emulator con proveedor y descargas simulados, incluidas concurrencia, cuotas y exclusión de contenido no apto.
- [ ] Verificar el recorrido con cron de Vercel, Gemini, Firebase y monitor reales tras configurar el despliegue.

## Fase 3: medición

- [x] Importador Search Console paginado con OAuth de solo lectura y persistencia idempotente.
- [x] Panel privado, sesiones firmadas, cola, errores, tokens, estados y revisión/aprobación/archivo.
- [ ] Autorizar cuenta de servicio y comprobar datos reales de Search Console.
- [ ] Analítica propia de visitas, circulación y clics sociales, con política de privacidad definida.
- [ ] Coste monetario por página, conciliación de intentos fallidos y agregados sin truncamientos.
- [ ] Detectar páginas huérfanas, contenido obsoleto y falta de tráfico con criterios acordados.
- [ ] Actualización, consolidación y poda controladas; alertas de cron y cuota.

## Fase 4: difusión

- [ ] Elegir redes, configurar perfiles, permisos y adaptadores de publicación con reintentos.
- [ ] Valorar boletín, guías, comparativas y cronologías; son decisiones opcionales del producto.
- [ ] Decidir monetización y plan de alojamiento compatible antes de introducir anuncios o afiliación.

## Próximo paso verificable

Configurar Firebase, Gemini, cron y monitor; desplegar reglas e índices y volver a desplegar Vercel. Generar y comprobar **una sola página** real antes de dejar actuar al cron diario. El contenido apto se programa sin revisión manual; los controles no se omiten para asegurar publicaciones.

No se han creado proyectos externos, gastado cuota de IA, publicado artículos en producción, habilitado indexación ni enviado publicaciones sociales. Las publicaciones de prueba solo existen en el emulador local.

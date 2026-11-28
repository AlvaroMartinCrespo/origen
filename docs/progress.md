# Avance y siguientes iteraciones

Este registro distingue código existente, comprobaciones locales e integraciones pendientes. El documento original de proyecto se conserva sin alterar.

## Fase 0: cimientos

- [x] Next.js, TypeScript estricto, ESLint, Prettier, dependencias locales y lockfile público.
- [x] Módulos de dominio, configuración centralizada y estilos exclusivamente SCSS.
- [x] Migración inicial, seed idempotente, RLS y permisos explícitos.
- [x] Pruebas de PostgreSQL embebido y CI de lint, formato, tipos, tests y build.
- [x] README, arquitectura, operaciones, modelo y ADR.
- [ ] Aplicar en Supabase remoto y verificar PostgREST con claves reales.
- [ ] Desplegar Vercel, conectar dominio y comprobar seguridad de producción.

## Fase 1: núcleo manual

- [x] Portada paginada, artículo, hubs, fuentes y política editorial.
- [x] Interfaz AIProvider, adaptador Gemini y comando manual con recuperación de fuentes.
- [x] Contrato Zod y JSON-LD con escape seguro.
- [x] Canonical, metadatos, robots, sitemap, llms.txt y fechas reales.
- [x] Configuración de redes para pie y sameAs sin perfiles ficticios.
- [ ] Conectar credenciales y generar/revisar/publicar una página real de extremo a extremo.
- [ ] Identificar responsable, canal de correcciones y perfiles reales.
- [ ] Validar rich results, rendimiento y Core Web Vitals con contenido real.

## Fase 2: automatización

- [x] RSS de NASA y Agencia SINC, candidatos recientes y espera de dos fuentes relacionadas.
- [x] Deduplicación léxica, prioridad por actualidad y brief estructurado.
- [x] Cola con idempotencia, cuota atómica, reintentos, recuperación y fencing de workers.
- [x] Calidad obligatoria y revisión humana de todas las generaciones.
- [x] Programación y publicación transaccional con revalidación.
- [x] Red relacionada bidireccional persistida y destinos públicos.
- [ ] Añadir Google Trends y eventos de Wikipedia tras acordar alcance y condiciones de acceso.
- [ ] Duplicidad semántica y deduplicación sobre todo el catálogo, no solo las últimas 500 páginas.
- [ ] Enlaces contextuales naturales en párrafos y auditoría de red a escala.
- [ ] Editor con revisiones atómicas para corregir páginas sin operar directamente en base de datos.
- [ ] Probar pipeline con cron, proveedor y Supabase reales antes de habilitar publicación automática de bajo riesgo.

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

Configurar Supabase y Gemini, aplicar migración/seed y publicar **una sola página** desde el comando manual tras revisar sus fuentes. Ese recorrido permite contrastar los contratos reales antes de ampliar descubrimiento o automatizar la publicación.

No se han creado proyectos externos, gastado cuota de IA, publicado artículos, habilitado indexación ni enviado publicaciones sociales.

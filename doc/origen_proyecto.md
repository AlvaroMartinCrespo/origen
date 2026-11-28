# Origen — Plataforma de generación automática de páginas

> Documento de proyecto · versión 2.0 · refinado a partir de `proyecto_generacion_paginas_seo.md`

---

## 1. Visión

**Origen** es una web que genera, publica y conecta automáticamente páginas sobre temas de actualidad e interés, todas creadas con IA, con un doble objetivo:

1. **Atraer tráfico** desde buscadores clásicos (SEO), buscadores con IA y asistentes (GEO).
2. **Mover a las personas** entre páginas: cada página lleva a otras relacionadas, y de ahí a tus redes sociales.

La portada es deliberadamente simple: un listado de las últimas páginas creadas, como un feed de noticias. El valor está en la red de páginas, no en la home.

### Principios de diseño

| Principio | Qué significa |
|---|---|
| **Escalable desde el día 1** | Arquitectura modular, cola de trabajos, proveedores de IA intercambiables |
| **Documentado** | Cada módulo y decisión queda escrito (ver sección 12) |
| **Calidad antes que cantidad** | Pocas páginas útiles superan a miles de páginas vacías |
| **Automático pero controlado** | Todo se automatiza, con filtros de calidad antes de publicar |
| **Barato** | Funciona con free tiers (Vercel, Supabase, Gemini) y sabe vivir con sus límites |

---

## 2. Stack

| Capa | Tecnología | Función |
|---|---|---|
| Frontend + backend | **Next.js** (App Router) + **TypeScript** | Páginas dinámicas, ISR, API routes |
| Alojamiento | **Vercel** | Despliegue, CDN, cron jobs |
| Base de datos | **Supabase** (Postgres) | Páginas, temas, enlaces, trabajos, configuración |
| IA | **Gemini Flash-Lite** (free tier, vía API) | Generación y adaptación del contenido |
| Fuentes de temas | Google Trends, RSS de noticias, Wikipedia (eventos actuales) | Detectar qué es de interés ahora |
| Medición | Google Search Console API + analítica propia | Impresiones, clics, qué páginas funcionan |

**Notas importantes sobre este stack**

- **Límites del free tier de Gemini:** tiene cuotas por minuto y por día que pueden cambiar. El sistema debe incluir una cola con límite de ritmo, reintentos y un presupuesto diario de generaciones. Verifica las cuotas vigentes antes de dimensionar nada.
- **Privacidad en free tier:** en el plan gratuito de Gemini, Google puede usar las peticiones para mejorar sus productos. No envíes datos sensibles.
- **Vercel Hobby:** el plan gratuito está pensado para uso no comercial. Si vas a monetizar (publicidad, afiliados), tendrás que pasar a Pro.
- **El proveedor de IA debe ser intercambiable** (ver `AIProvider` en la sección 5): si cambian las cuotas, solo se toca un adaptador.

---

## 3. Arquitectura general

```
                ┌──────────────────────┐
                │   Fuentes de temas   │  Trends · RSS · Wikipedia
                └──────────┬───────────┘
                           ▼
┌──────────────────────────────────────────────────────┐
│                  PIPELINE DE CONTENIDO               │
│                                                      │
│  1. Descubrir tema  →  2. Deduplicar  →  3. Brief    │
│          ↓                                           │
│  4. Generar (Gemini) →  5. Control de calidad        │
│          ↓                                           │
│  6. Enlazado automático → 7. Publicar → 8. Difundir  │
└──────────────────────────┬───────────────────────────┘
                           ▼
                ┌──────────────────────┐
                │  Supabase (Postgres) │
                └──────────┬───────────┘
                           ▼
        ┌──────────────────────────────────────┐
        │  Next.js en Vercel (ISR + CDN)       │
        │  Home · Página · Tema · Sitemap · …  │
        └──────────────────────────────────────┘
```

**Ejecución:** los pasos del pipeline se ejecutan como trabajos independientes (`jobs`) disparados por Vercel Cron, cada uno corto y reintentable. Así se evitan los límites de duración de las funciones serverless y un fallo no rompe todo el flujo.

---

## 4. Estructura del proyecto

Organización por **módulos de dominio**, no por tipo de archivo. Cada módulo es autónomo y expone una API pública pequeña.

```text
origen/
├── README.md                    # Qué es, cómo arrancar
├── docs/
│   ├── architecture.md          # Visión técnica
│   ├── pipeline.md              # Flujo de generación paso a paso
│   ├── seo-geo.md               # Estrategia SEO/GEO
│   ├── data-model.md            # Esquema de base de datos
│   ├── operations.md            # Cron, límites, despliegue, incidencias
│   ├── prompts.md               # Versiones de prompts y su historial
│   └── adr/                     # Decisiones de arquitectura (una por archivo)
│       ├── 0001-nextjs-supabase.md
│       └── 0002-ai-provider-abstraction.md
│
├── supabase/
│   ├── migrations/              # SQL versionado
│   └── seed.sql
│
├── src/
│   ├── app/                     # Rutas (solo orquestación, sin lógica de negocio)
│   │   ├── page.tsx             # Home: feed de últimas páginas
│   │   ├── [slug]/page.tsx      # Página generada
│   │   ├── tema/[topic]/page.tsx# Hub temático
│   │   ├── sobre-origen/page.tsx
│   │   ├── sitemap.ts
│   │   ├── robots.ts
│   │   ├── llms.txt/route.ts    # Resumen del sitio para IAs
│   │   └── api/
│   │       ├── cron/{discover,generate,publish,measure}/route.ts
│   │       └── revalidate/route.ts
│   │
│   ├── modules/
│   │   ├── discovery/           # Detección de temas (Trends, RSS, Wikipedia)
│   │   ├── generation/          # Briefs, prompts, llamada a la IA, parseo
│   │   ├── quality/             # Controles automáticos antes de publicar
│   │   ├── linking/             # Enlazado interno y "siguiente lectura"
│   │   ├── publishing/          # Estados, programación, revalidación
│   │   ├── seo/                 # Metadatos, JSON-LD, canonical, sitemap
│   │   ├── social/              # Redes del sitio, difusión de páginas nuevas
│   │   ├── analytics/           # Search Console, métricas propias
│   │   └── jobs/                # Cola, reintentos, límites de ritmo
│   │
│   ├── providers/
│   │   └── ai/
│   │       ├── types.ts         # Interfaz AIProvider
│   │       ├── gemini.ts        # Implementación actual
│   │       └── index.ts         # Selección por variable de entorno
│   │
│   ├── components/              # UI reutilizable
│   ├── lib/                     # Utilidades (supabase client, env, logger)
│   ├── config/
│   │   ├── site.ts              # Nombre, dominio, redes sociales
│   │   └── pipeline.ts          # Umbrales, límites, horarios
│   └── types/
│
├── tests/
├── .env.example
└── .github/workflows/           # Lint, tipos, tests en cada PR
```

**Reglas de organización**

- `app/` solo enruta y renderiza. La lógica vive en `modules/`.
- Un módulo no importa de otro módulo salvo por su `index.ts` público.
- Toda variable de entorno se lee en un único sitio (`lib/env.ts`) y se valida al arrancar.
- Todo lo configurable (umbrales, redes sociales, horarios) va en `config/`, nunca en el código.

---

## 5. Pipeline de contenido

### 5.1 Descubrimiento de temas

- Fuentes: Google Trends, feeds RSS de medios, eventos actuales de Wikipedia.
- Cada tema candidato se guarda en `topics` con su fuente y fecha.
- **Deduplicación:** antes de aceptar un tema se comprueba que no existe ya una página con la misma intención (comparación por slug, palabras clave y similitud semántica). Evita la canibalización.
- **Priorización:** puntuación por actualidad, encaje con los temas del sitio y existencia de páginas relacionadas a las que enlazar.

### 5.2 Brief de generación

Antes de escribir, se construye un brief estructurado: tema, intención de búsqueda (informar, comparar, explicar, resumir), ángulo diferenciador, entidades clave, preguntas a responder y páginas existentes relacionadas.

### 5.3 Generación con IA

- La IA devuelve **JSON estructurado** (no texto libre), validado con un esquema (por ejemplo Zod).
- Campos: título, meta título, meta descripción, resumen de respuesta rápida, secciones, preguntas frecuentes, entidades, temas relacionados sugeridos.
- Los prompts están **versionados** (`prompt_version` en cada trabajo) para poder comparar resultados.
- Interfaz de proveedor:

```ts
interface AIProvider {
  generate(input: GenerationInput): Promise<GenerationOutput>;
  readonly name: string;
  readonly limits: { requestsPerMinute: number; requestsPerDay: number };
}
```

### 5.4 Control de calidad (obligatorio antes de publicar)

| Control | Qué comprueba |
|---|---|
| Esquema | El JSON es válido y completo |
| Longitud y estructura | Mínimos de contenido útil, jerarquía de encabezados |
| Duplicidad | Similitud con páginas existentes por debajo del umbral |
| Fuentes | Las afirmaciones factuales o de actualidad citan una fuente |
| Enlaces | Los enlaces internos apuntan a páginas publicadas |
| Temas sensibles | Salud, finanzas, legal, política: **siempre a revisión manual** |
| Puntuación global | Si no supera el umbral, va a `review` en vez de publicarse |

### 5.5 Enlazado interno (el motor de circulación)

Cada página contiene:

- Enlaces contextuales dentro del texto hacia páginas relacionadas.
- Bloque **«Sigue explorando»** con 3–5 páginas afines.
- Enlace a su **hub temático**.
- Las páginas nuevas se enlazan también desde páginas antiguas relevantes (enlazado bidireccional), para que no queden huérfanas.

Se registra cada enlace en la tabla `page_links` para poder auditar la red (páginas huérfanas, páginas sin salida, clústeres débiles).

### 5.6 Publicación y difusión

1. Estado `published` + `published_at`.
2. Revalidación de la página, la home, el hub y el sitemap (ISR bajo demanda).
3. Difusión opcional a las redes sociales configuradas.

---

## 6. Página principal

Mínima y orientada a circulación:

- Cabecera con nombre y descripción de Origen.
- **Feed de últimas páginas creadas**, estilo noticias: título, resumen corto, tema, fecha.
- Acceso a los hubs temáticos.
- Pie con **todas las redes sociales**.

Nada más. La home no compite por posicionamiento; su trabajo es repartir visitantes hacia las páginas y dar a los rastreadores un punto de entrada que siempre se actualiza.

---

## 7. Estrategia SEO

**SEO técnico (cada página)**

- Título y meta descripción únicos.
- Un solo `H1`, jerarquía lógica de `H2`/`H3`.
- URL legible y estable (slug definitivo desde la creación).
- Canonical, `robots` y código HTTP correctos.
- Sitemap XML actualizado automáticamente (con `lastmod` real).
- Renderizado en servidor/estático con ISR: HTML completo para los rastreadores.
- Rendimiento: imágenes optimizadas, buenas Core Web Vitals, móvil primero.
- Datos estructurados (`Article`, `FAQPage`, `BreadcrumbList`) solo cuando correspondan al contenido real.

**Arquitectura de contenido**

- Estructura en **clústeres**: hub temático ↔ páginas satélite, con enlaces en ambos sentidos.
- Una intención de búsqueda por página.

**Indexación**

El sitemap ayuda a descubrir las páginas, pero **no garantiza la indexación ni la posición**. Search Console sirve para medir y diagnosticar, no para forzar indexación masiva.

---

## 8. Estrategia GEO (búsqueda con IA)

Para que ChatGPT, Perplexity, Gemini, Google AI Overviews y similares entiendan y citen Origen:

| Táctica | Implementación |
|---|---|
| **Respuesta primero** | Cada página abre con un resumen de 2–3 frases que responde a la pregunta principal |
| **Estructura extraíble** | Encabezados en forma de pregunta, listas, tablas, definiciones claras |
| **Entidades explícitas** | Nombres, fechas, lugares y conceptos claros y consistentes |
| **Fuentes citadas** | Las IAs favorecen contenido que cita y es verificable |
| **Frescura visible** | `datePublished` y `dateModified` reales, mostrados en la página |
| **Datos estructurados** | JSON-LD completo; `sameAs` apuntando a las redes sociales de Origen |
| **`robots.txt` abierto** | Permitir los rastreadores de IA que quieras que lean el sitio |
| **`llms.txt`** | Archivo en la raíz que resume el sitio y sus secciones principales |
| **Página «Sobre Origen»** | Quién está detrás, cómo se genera el contenido, política editorial |
| **Transparencia** | Indicar que el contenido se genera con IA y cuándo se revisó |

---

## 9. Modelo de datos

```text
topics ──< pages >── page_links ──> pages
   │         │
   │         ├──< page_sources
   │         ├──< page_revisions
   │         └──< quality_checks
   │
   └──< generation_jobs

site_settings   (redes sociales, configuración)
social_posts    (difusión de páginas)
metrics_daily   (Search Console + analítica por página)
```

**Tablas principales**

| Tabla | Campos clave |
|---|---|
| `topics` | `id`, `name`, `slug`, `description`, `parent_id` (hub), `created_at` |
| `topic_candidates` | `id`, `title`, `source`, `source_url`, `score`, `status`, `discovered_at` |
| `pages` | `id`, `slug`, `title`, `meta_title`, `meta_description`, `answer_summary`, `content` (JSON), `topic_id`, `status` (`draft` · `review` · `scheduled` · `published` · `archived`), `quality_score`, `canonical_url`, `published_at`, `updated_at`, `last_reviewed_at` |
| `page_links` | `from_page_id`, `to_page_id`, `anchor_text`, `type` (`contextual` · `related` · `hub`) |
| `page_sources` | `page_id`, `title`, `url`, `accessed_at` |
| `page_revisions` | `page_id`, `content`, `prompt_version`, `created_at` |
| `quality_checks` | `page_id`, `check`, `passed`, `details`, `created_at` |
| `generation_jobs` | `id`, `type`, `payload`, `status`, `attempts`, `model`, `prompt_version`, `error_message`, `run_after`, `created_at`, `completed_at` |
| `site_settings` | `key`, `value` (redes sociales, flags) |
| `social_posts` | `page_id`, `network`, `status`, `posted_at` |
| `metrics_daily` | `page_id`, `date`, `impressions`, `clicks`, `ctr`, `position`, `visits` |

**Seguridad en Supabase**

- Row Level Security activada en todas las tablas.
- Lectura pública solo de `pages` con `status = 'published'`.
- Escritura únicamente desde el servidor con la clave de servicio (nunca expuesta al cliente).

**Escalabilidad:** índices en `slug`, `status`, `topic_id`, `published_at`; paginación en todos los listados; `page_links` normalizada para consultar la red de enlaces sin escanear contenido.

---

## 10. Gestión de límites y costes (free tiers)

| Riesgo | Mitigación |
|---|---|
| Cuota diaria de Gemini agotada | Presupuesto diario configurable; los trabajos sobrantes pasan al día siguiente |
| Límite de peticiones por minuto | Limitador de ritmo en `jobs` + reintento con espera creciente |
| Funciones serverless con tiempo limitado | Un trabajo = una tarea corta; el pipeline son varios trabajos |
| Base de datos con límite de tamaño | Guardar contenido estructurado y comprimible; archivar revisiones antiguas |
| Fallo del proveedor de IA | Interfaz `AIProvider` y posibilidad de configurar uno alternativo |
| Cron que no se ejecuta | Registro de última ejecución y alerta si no hay actividad en X horas |

Registrar el **coste por página** (tokens consumidos, reintentos) desde el principio.

---

## 11. Riesgos y buenas prácticas

**El mayor riesgo del proyecto es publicar muchas páginas de poco valor.** Google considera abuso la generación masiva de contenido cuyo propósito principal sea manipular los resultados de búsqueda, y puede degradar o ignorar un sitio entero por ello. Para un sitio 100 % generado por IA, esto no es un detalle: es el riesgo central.

Medidas de diseño:

- **Ritmo controlado:** empezar con pocas páginas al día y escalar solo si las métricas lo justifican.
- **Valor real por página:** que aporte contexto, síntesis o un ángulo útil, no solo reescribir lo que dice la primera fuente.
- **Nada de datos inventados:** estadísticas, citas y fechas deben provenir de fuentes recuperadas, no de la memoria del modelo. En temas de actualidad esto es crítico, porque el modelo no conoce los hechos recientes por sí solo: hay que **dársele el material de las fuentes** en el brief.
- **Temas sensibles a revisión manual:** salud, finanzas, legal y política.
- **Poda:** archivar o consolidar páginas sin impresiones tras un periodo razonable.
- **Enlaces naturales:** la red interna debe ayudar al lector; evitar patrones artificiales (todas las páginas enlazando a todas).
- **Cumplimiento con las fuentes:** no copiar texto de terceros; resumir con palabras propias y citar.
- **Transparencia:** indicar el uso de IA y mantener una página editorial clara.

---

## 12. Documentación y convenciones

La documentación forma parte del producto, no es un extra.

- **`README.md`:** qué es Origen, requisitos, cómo arrancar en 5 minutos.
- **`docs/architecture.md`:** diagrama y responsabilidades de cada módulo.
- **`docs/adr/`:** una decisión de arquitectura por archivo (contexto, decisión, consecuencias). Ejemplo: «Por qué Gemini Flash-Lite y cómo cambiar de proveedor».
- **`docs/prompts.md`:** cada versión de prompt, qué cambia y qué resultado dio.
- **`docs/operations.md`:** qué hacer si falla un cron, se agota la cuota o hay que republicar.
- **Código:** TypeScript estricto, ESLint + Prettier, tests de los módulos críticos (calidad, enlazado, slugs), CI en cada PR.
- **Git:** ramas por funcionalidad, commits convencionales (`feat:`, `fix:`, `docs:`), migraciones SQL siempre versionadas.
- **Configuración:** `.env.example` completo y comentado; ningún secreto en el repositorio.

---

## 13. Hoja de ruta

### Fase 0 — Cimientos
- Repositorio, estructura de carpetas, TypeScript estricto, lint y CI.
- Proyecto Supabase con migraciones iniciales y RLS.
- Despliegue en Vercel con dominio configurado.
- README, `docs/architecture.md` y primeros ADR.

### Fase 1 — Núcleo manual
- Plantilla de página y ruta `/[slug]`.
- Home con feed de últimas páginas.
- Interfaz `AIProvider` + adaptador Gemini.
- Generación de una página desde un tema introducido a mano.
- Metadatos, JSON-LD, sitemap, `robots.txt`, `llms.txt`.
- Redes sociales en pie y en `sameAs`.

**Objetivo:** una página generada, publicada y técnicamente impecable.

### Fase 2 — Pipeline automático
- Descubrimiento de temas (Trends, RSS, Wikipedia).
- Deduplicación y priorización.
- Cola de trabajos con límites de ritmo y reintentos.
- Controles de calidad y estado `review`.
- Enlazado interno automático y hubs temáticos.
- Publicación programada.

**Objetivo:** el sistema produce páginas por sí solo, con cola de revisión para lo dudoso.

### Fase 3 — Medición y optimización
- Integración con Search Console.
- Panel de administración: páginas, estados, errores, cola, coste por página.
- Detección de páginas huérfanas, sin tráfico u obsoletas.
- Actualización y poda automáticas con criterios definidos.

**Objetivo:** que los datos decidan qué se crea, qué se mejora y qué se retira.

### Fase 4 — Difusión y crecimiento
- Publicación automática en redes sociales.
- Boletín o sistema de «volver a visitar» si procede.
- Nuevos tipos de página (guías, comparativas, cronologías).
- Valorar monetización.

---

## 14. Métricas

| Métrica | Qué indica |
|---|---|
| Páginas publicadas / en revisión / archivadas | Estado del catálogo |
| URLs descubiertas vs. indexadas | Si Google acepta el contenido |
| Impresiones, clics, CTR, posición media | Rendimiento en búsqueda |
| **Páginas vistas por visita** | Si la red de enlaces mueve a la gente (métrica clave de Origen) |
| Tasa de rebote y salida | Dónde se rompe el flujo |
| Clics a redes sociales | Conversión hacia tus perfiles |
| Citas desde IAs (si son detectables) | Rendimiento GEO |
| Coste y tiempo por página | Eficiencia del pipeline |
| % de páginas que pasan calidad a la primera | Salud del prompt y del pipeline |

---

## 15. Decisiones pendientes

1. **Alcance temático.** ¿Cualquier tema de actualidad, o un conjunto acotado de áreas? Un sitio sobre «todo» es difícil de posicionar y de enlazar con coherencia; los clústeres temáticos ayudan mucho. Recomendación: empezar con 3–5 áreas.
2. **Nivel de automatización inicial.** Recomendado: publicación automática solo para temas no sensibles con puntuación alta; el resto, revisión manual.
3. **Fuentes y derechos.** Qué fuentes de noticias se usan y cómo se citan.
4. **Idioma(s).** Español solo, o multiidioma desde el inicio (afecta a URLs y `hreflang`).
5. **Dominio.** Subdominio de Vercel al inicio; dominio propio cuanto antes, porque un `*.vercel.app` limita la autoridad y la marca.
6. **Monetización.** Si habrá publicidad o afiliados, el plan de Vercel y las políticas de las redes publicitarias condicionan el diseño.
7. **Difusión social.** Qué redes se automatizan y cuáles se mantienen a mano.

---

## 16. Recomendación final

Construye Origen en capas: primero cimientos y documentación, luego una página perfecta, luego el pipeline y, solo después, la escala. La arquitectura modular y la interfaz de proveedor de IA permiten crecer sin reescribir.

**La ventaja de Origen no será publicar más páginas que otros, sino que cada una merezca ser encontrada, enlace de forma natural con otras y deje al visitante con ganas de seguir explorando.**

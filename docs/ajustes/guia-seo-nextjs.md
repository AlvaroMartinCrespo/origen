# Guía de implementación SEO/GEO — basada en devalvaro.vercel.app

Este documento describe, de forma objetiva y reproducible, **todo el sistema de SEO técnico y de contenido** implementado en un proyecto Next.js (App Router) real, para que una IA lo replique en otro proyecto distinto manteniendo el mismo nivel de cobertura.

**Instrucciones para la IA que reciba este documento:** analiza el proyecto actual (stack, páginas, contenido dinámico o estático) y aplica cada sección adaptando las rutas, nombres y datos al proyecto nuevo. Si el stack no es Next.js App Router, traduce cada técnica a su equivalente (por ejemplo: `<Helmet>` o `vue-meta` en vez de la Metadata API, un sitemap generado en build en vez de una route de Next, etc.), pero conserva el mismo alcance: no te dejes ninguna sección sin implementar salvo que el proyecto no tenga el tipo de contenido correspondiente (p. ej. si no hay blog, omite el apartado de posts).

---

## 0. Resumen del stack de referencia

- **Framework:** Next.js (App Router) + TypeScript.
- **Hosting:** Vercel (Vercel Cron para tareas programadas).
- **Contenido dinámico:** blog con posts guardados en base de datos (Supabase), generados automáticamente con un LLM (Groq) e imágenes de banco gratuito (Pexels).
- **Metadatos:** Next.js Metadata API (`export const metadata` / `generateMetadata`).
- **Datos estructurados:** JSON-LD inyectado con `<script type="application/ld+json">` (o `next/script`) en cada página, con `@graph` para combinar varias entidades relacionadas por `@id`.

Si el proyecto nuevo usa otro framework, mantén exactamente el mismo **inventario de piezas** (lista más abajo) aunque cambie la sintaxis:

1. `<title>` y `<meta name="description">` únicos por página.
2. `<link rel="canonical">` por página.
3. Open Graph (`og:*`) y Twitter Cards (`twitter:*`) por página.
4. JSON-LD (datos estructurados schema.org) por tipo de página.
5. `sitemap.xml` dinámico.
6. `robots.txt` con reglas y referencia al sitemap.
7. `manifest.json`/`manifest.webmanifest` (PWA básico, ayuda a integridad de marca).
8. Feed RSS (`feed.xml`) si hay blog.
9. `llms.txt` (GEO: indexación para IA/LLMs, ver sección 8).
10. Optimización de imágenes (formatos modernos, `alt` descriptivo, lazy loading).
11. Cabeceras HTTP de seguridad y caché.
12. Enlazado interno (breadcrumbs, "posts relacionados", filtros).
13. `noindex` explícito en páginas privadas (login, dashboard, admin).
14. Verificación de propiedad en Google Search Console.

---

## 1. Metadatos base (`<title>`, `<meta description>`, keywords, canonical)

### 1.1 Metadata global (layout raíz)

En el layout raíz se define una plantilla de título y los metadatos que aplican a todo el sitio salvo que una página los sobrescriba:

```tsx
// app/layout.tsx
import type { Metadata, Viewport } from 'next';

const siteUrl = 'https://tu-dominio.com';

export const metadata: Metadata = {
  title: {
    default: 'Nombre del sitio - Claim/descripción corta',
    template: '%s | Nombre del sitio', // así cada página hija solo define "title: 'Blog'" y queda "Blog | Nombre del sitio"
  },
  description: 'Descripción general del sitio, 140-160 caracteres, con las 2-3 keywords principales.',
  applicationName: 'Nombre del sitio',
  authors: [{ name: 'Nombre del autor/empresa', url: siteUrl }],
  creator: 'Nombre del autor/empresa',
  publisher: 'Nombre del autor/empresa',
  category: 'technology', // o la categoría que aplique
  keywords: ['keyword 1', 'keyword 2', 'keyword 3', /* 5-10 términos relevantes, sin spam */],
  metadataBase: new URL(siteUrl), // IMPRESCINDIBLE: permite usar rutas relativas en el resto de metadata sin repetir el dominio
  manifest: '/manifest.webmanifest',
  verification: {
    google: 'CODIGO_DE_VERIFICACION_SEARCH_CONSOLE',
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180' }],
  },
  alternates: {
    canonical: '/',
    languages: {
      'es-ES': '/', // añade una entrada por cada idioma real que tenga el sitio
      'x-default': '/',
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: { /* ver sección 2 */ },
  twitter: { /* ver sección 2 */ },
  other: {
    'google-site-verification': 'CODIGO_DE_VERIFICACION_SEARCH_CONSOLE', // redundante con "verification.google" pero no estorba
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F5F5' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
  colorScheme: 'light dark',
};
```

### 1.2 Metadata por página estática

Cada página estática (about, servicios, contacto, etc.) exporta su propio `metadata` con `title`, `description` (única, no copiada de otra página), `keywords` específicas y `alternates.canonical` apuntando a su propia ruta:

```tsx
// app/sobre-mi/page.tsx
export const metadata: Metadata = {
  title: 'Sobre mí', // se combina con el template global -> "Sobre mí | Nombre del sitio"
  description: 'Descripción específica de esta página, 140-160 caracteres.',
  keywords: ['keyword específica 1', 'keyword específica 2'],
  alternates: { canonical: '/sobre-mi' },
  openGraph: {
    title: 'Sobre mí | Nombre del sitio',
    description: 'Versión de la descripción para redes sociales (puede ser algo distinta).',
    url: '/sobre-mi',
    type: 'profile', // 'website' | 'profile' | 'article' según el tipo de contenido
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sobre mí | Nombre del sitio',
    description: 'Misma descripción que openGraph.',
  },
};
```

### 1.3 Metadata por página dinámica (`generateMetadata`)

Para rutas dinámicas (posts de blog, fichas de producto/proyecto, etc.) usa `generateMetadata` async, que lee el contenido real (de la base de datos, CMS o array) y genera metadatos únicos por cada slug — esto es crítico: **nunca dejes una `description` genérica compartida entre decenas de páginas dinámicas**, es uno de los errores de SEO más comunes.

```tsx
// app/blog/[slug]/page.tsx
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return { title: 'Contenido no encontrado' };

  return {
    title: post.title,
    description: post.excerpt, // generado o escrito específicamente para SEO, <= 160 caracteres
    keywords: post.tags,
    authors: [{ name: 'Nombre del autor', url: siteUrl }],
    category: post.topic,
    alternates: { canonical: `/blog/${post.slug}` },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
    },
    openGraph: {
      title: post.title,
      description: post.excerpt,
      url: `${siteUrl}/blog/${post.slug}`,
      type: 'article',
      publishedTime: new Date(post.date).toISOString(),
      modifiedTime: new Date(post.updated_at ?? post.date).toISOString(),
      authors: ['Nombre del autor'],
      tags: post.tags,
      images: post.image_url ? [{ url: post.image_url, width: 1200, height: 600, alt: post.image_alt }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.excerpt,
      images: post.image_url ? [post.image_url] : undefined,
    },
  };
}

export async function generateStaticParams() {
  const posts = await getAllPosts();
  return posts.map((post) => ({ slug: post.slug })); // pre-renderiza todas las páginas conocidas en build
}
```

### 1.4 Reglas de calidad para `description`

- 140-160 caracteres (Google recorta a partir de ~160).
- Una por página, nunca duplicada.
- Contiene la keyword principal de la página, de forma natural (no keyword stuffing).
- Escrita para humanos primero, no solo para el buscador (impacta el CTR en resultados).

### 1.5 Excluir páginas privadas del índice

Cualquier página de login, panel de administración o similar debe llevar `robots: { index: false, follow: false }` en su propia metadata, y además su ruta debe estar en el `disallow` del `robots.ts` (sección 4):

```tsx
// app/dashboard/page.tsx
export const metadata: Metadata = {
  title: 'Panel de administración',
  robots: { index: false, follow: false },
};
```

---

## 2. Open Graph y Twitter Cards

Todas las páginas relevantes (home, estáticas y dinámicas) deben incluir ambos bloques dentro de `metadata`:

```tsx
openGraph: {
  type: 'website', // 'article' para posts de blog, 'profile' para páginas de perfil
  siteName: 'Nombre del sitio',
  locale: 'es_ES',
  url: siteUrl,
  title: '...',
  description: '...',
  images: [{ url: `${siteUrl}/images/og-cover.webp`, width: 1200, height: 630, alt: 'Texto alternativo de la imagen' }],
},
twitter: {
  card: 'summary_large_image',
  site: '@usuario_de_x_del_sitio_o_empresa', // handle de la cuenta del sitio/marca
  creator: '@usuario_de_x_del_autor',        // handle del autor del contenido (puede coincidir con site)
  title: '...',
  description: '...',
  images: [`${siteUrl}/images/og-cover.webp`],
},
```

Checklist de imagen OG:

- Tamaño recomendado **1200×630px** (ratio 1.91:1), formato `.webp` o `.jpg`.
- Una imagen OG genérica de marca para el sitio (home y páginas estáticas) y, si el contenido lo permite, una imagen específica por post/producto (ver `post.image_url` en el ejemplo anterior).
- `alt` descriptivo siempre.

---

## 3. Datos estructurados (JSON-LD / schema.org)

Se inyecta un bloque `<script type="application/ld+json">` en cada página, usando `@graph` para combinar varias entidades que se referencian entre sí por `@id`. Esto evita duplicar información (por ejemplo, el `Person`/`Organization` del sitio se define una vez y se referencia con `{ '@id': '${siteUrl}/#person' }` desde cualquier otra página).

### 3.1 Entidad raíz del sitio (en el layout, una sola vez)

```tsx
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person', // o 'Organization' si es una empresa
      '@id': `${siteUrl}/#person`,
      name: 'Nombre completo',
      alternateName: 'Alias o siglas',
      url: siteUrl,
      image: `${siteUrl}/ruta/a/foto-o-logo.webp`,
      jobTitle: 'Puesto/rol',
      knowsAbout: ['Tema 1', 'Tema 2', 'Tema 3'],
      worksFor: { '@type': 'Organization', name: 'Empresa (si aplica)' },
      sameAs: [
        'https://github.com/usuario',
        'https://www.linkedin.com/in/usuario',
        'https://x.com/usuario',
        // todos los perfiles sociales reales del sitio/autor
      ],
      email: 'contacto@tu-dominio.com',
      address: { '@type': 'PostalAddress', addressLocality: 'Ciudad', addressCountry: 'XX' },
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      name: 'Nombre del sitio',
      url: siteUrl,
      inLanguage: 'es-ES',
      publisher: { '@id': `${siteUrl}/#person` },
    },
  ],
};
```

Inserción (Next.js App Router, en el `<head>` del layout):

```tsx
<Script
  id="json-ld-profile"
  type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
/>
```

> El `.replace(/</g, '\\u003c')` es importante: evita que datos dinámicos (por ejemplo un título de post que contenga `</script>`) rompan el HTML.

### 3.2 Tipos de página → tipo de schema recomendado

| Página                          | `@type` principal                          | Notas |
|----------------------------------|---------------------------------------------|-------|
| Home                              | `WebSite` (+ `Person`/`Organization`)       | Ya cubierto en el layout raíz |
| Página "Sobre mí" / "Sobre nosotros" | `ProfilePage` con `mainEntity` -> `{'@id': '#person'}` | Reutiliza la entidad Person |
| Listado (blog, proyectos, catálogo) | `CollectionPage` + `ItemList`             | `ItemList.itemListElement` con `position`, `url`, `name` de cada item |
| Post de blog / artículo           | `BlogPosting` (o `Article`)                 | Ver 3.3 |
| Ficha de producto/proyecto        | `CreativeWork` o `Product`                  | Según si es contenido creativo o e-commerce |
| Certificaciones/formación         | `EducationalOccupationalCredential` dentro de un `ItemList` | |
| Cualquier página con jerarquía de navegación | `BreadcrumbList`                  | Añadir siempre que haya más de 1 nivel de profundidad |

### 3.3 Ejemplo: página de post de blog (`BlogPosting` + `BreadcrumbList`)

```tsx
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BlogPosting',
      '@id': `${siteUrl}/blog/${post.slug}#article`,
      headline: post.title,
      description: post.excerpt,
      image: post.image_url,
      url: `${siteUrl}/blog/${post.slug}`,
      datePublished: new Date(post.date).toISOString(),
      dateModified: new Date(post.updated_at ?? post.date).toISOString(),
      keywords: post.tags?.join(', '),
      articleSection: post.topic,
      inLanguage: 'es-ES',
      articleBody: post.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), // texto plano, sin HTML
      author: { '@id': `${siteUrl}/#person`, '@type': 'Person', name: 'Nombre', url: siteUrl },
      publisher: { '@id': `${siteUrl}/#person` },
      mainEntityOfPage: { '@type': 'WebPage', '@id': `${siteUrl}/blog/${post.slug}` },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: siteUrl },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${siteUrl}/blog` },
        { '@type': 'ListItem', position: 3, name: post.title, item: `${siteUrl}/blog/${post.slug}` },
      ],
    },
  ],
};
```

### 3.4 Ejemplo: listado con `ItemList` (blog, proyectos, catálogo)

```tsx
{
  '@type': 'CollectionPage',
  '@id': `${siteUrl}/proyectos#webpage`,
  url: `${siteUrl}/proyectos`,
  name: 'Proyectos',
  description: metadata.description,
  inLanguage: 'es-ES',
  mainEntity: { '@id': `${siteUrl}/proyectos#itemlist` },
},
{
  '@type': 'ItemList',
  '@id': `${siteUrl}/proyectos#itemlist`,
  name: 'Listado de proyectos',
  numberOfItems: items.length,
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    url: `${siteUrl}/proyectos/${item.slug}`,
    name: item.title,
  })),
},
```

### 3.5 Validación

Después de implementar, valida siempre con:
- Google Rich Results Test: https://search.google.com/test/rich-results
- Schema Markup Validator: https://validator.schema.org/

---

## 4. `robots.txt` dinámico

```ts
// app/robots.ts
import type { MetadataRoute } from 'next';

const siteUrl = 'https://tu-dominio.com';
export const revalidate = 1800; // regenera cada 30 min, ajusta según necesidad

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/dashboard', '/login', '/admin', '/api/'], // toda ruta privada o técnica
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
```

Reglas:
- Nunca bloquear rutas de contenido público (`/blog`, `/proyectos`, etc.).
- Bloquear siempre `/api/` (a menos que sirva contenido indexable), paneles de administración y login.
- Referenciar siempre el sitemap desde aquí.

---

## 5. `sitemap.xml` dinámico

Combina páginas estáticas (con prioridad y frecuencia de cambio manuales) con páginas dinámicas generadas a partir del contenido real (posts, productos, etc.):

```ts
// app/sitemap.ts
import { MetadataRoute } from 'next';
import { getAllProjects } from '@/lib/data';
import { getAllPosts } from '@/lib/blog';

const siteUrl = 'https://tu-dominio.com';
export const revalidate = 1800;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getAllPosts();
  const projects = await getAllProjects();

  const staticPages: MetadataRoute.Sitemap = [
    { url: siteUrl, lastModified: new Date(), changeFrequency: 'yearly', priority: 1 },
    { url: `${siteUrl}/sobre-mi`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${siteUrl}/proyectos`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${siteUrl}/blog`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${siteUrl}/contacto`, lastModified: new Date(), changeFrequency: 'yearly', priority: 0.5 },
  ];

  const projectPages = projects.map((p) => ({
    url: `${siteUrl}/proyectos/${p.slug}`,
    lastModified: new Date(),
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  const blogPages = posts.map((post) => ({
    url: `${siteUrl}/blog/${post.slug}`,
    lastModified: new Date(post.updated_at ?? post.date),
    changeFrequency: 'weekly' as const,
    priority: 0.9, // el contenido de blog suele priorizarse alto por ser el que más se actualiza
    images: post.image_url ? [post.image_url] : undefined,
  }));

  return [...staticPages, ...projectPages, ...blogPages];
}
```

### 5.1 Trampa conocida: caracteres especiales en URLs de imagen

Si usas imágenes externas (por ejemplo de un banco de imágenes) cuyas URLs llevan parámetros con `&` sin codificar, Next.js **no** escapa entidades XML al generar el sitemap desde `MetadataRoute.Sitemap`, lo que rompe el XML resultante (error típico de Google Search Console: `EntityRef: expecting ';'`). Workaround manual:

```ts
function escapeXml(value: string): string {
  return value.replace(/[&<>'"]/g, (char) => {
    switch (char) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case "'": return '&apos;';
      case '"': return '&quot;';
      default: return char;
    }
  });
}
// úsalo al construir el campo `images` de cada entrada del sitemap: images: [escapeXml(post.image_url)]
```

Aplica lo mismo en el feed RSS (sección 7).

---

## 6. `manifest.json` (PWA básico)

Aporta identidad de marca consistente y ayuda a que buscadores y navegadores entiendan el sitio como una entidad coherente:

```ts
// app/manifest.ts
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Nombre completo del sitio',
    short_name: 'Nombre corto',
    description: 'Descripción breve del sitio.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#TU_COLOR_DE_MARCA',
    lang: 'es-ES',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
```

---

## 7. Feed RSS (`feed.xml`) — solo si hay blog

Facilita la sindicación del contenido y da otra señal de "sitio activo y bien estructurado" a buscadores y agregadores:

```ts
// app/feed.xml/route.ts
import { getAllPosts } from '@/lib/blog';

const siteUrl = 'https://tu-dominio.com';
export const revalidate = 1800;

function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export async function GET() {
  const posts = await getAllPosts();
  const lastBuildDate = posts[0]?.updated_at || posts[0]?.date || new Date().toISOString();

  const items = posts.map((post) => `
    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${siteUrl}/blog/${encodeURIComponent(post.slug)}</link>
      <guid isPermaLink="true">${siteUrl}/blog/${encodeURIComponent(post.slug)}</guid>
      <description>${escapeXml(post.excerpt)}</description>
      <pubDate>${new Date(post.date).toUTCString()}</pubDate>
      ${post.tags.map((tag) => `<category>${escapeXml(tag)}</category>`).join('')}
    </item>`).join('');

  const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Blog de Nombre del sitio</title>
    <link>${siteUrl}/blog</link>
    <description>Descripción del blog.</description>
    <language>es-ES</language>
    <lastBuildDate>${new Date(lastBuildDate).toUTCString()}</lastBuildDate>
    <atom:link href="${siteUrl}/feed.xml" rel="self" type="application/rss+xml" />${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
    },
  });
}
```

Enlázalo desde el `<head>` del layout raíz:

```tsx
<link rel="alternate" type="application/rss+xml" title="Blog de Nombre del sitio" href="/feed.xml" />
```

---

## 8. `llms.txt` — GEO (Generative Engine Optimization)

Además del SEO clásico para Google/Bing, se genera un endpoint en markdown plano pensado para que los **motores de IA y LLMs** (buscadores conversacionales, agentes, crawlers de modelos) entiendan rápidamente la estructura y el contenido del sitio sin tener que rastrear todo el HTML:

```ts
// app/llms.txt/route.ts
import { getAllPosts } from '@/lib/blog';
import { getAllProjects, profile } from '@/lib/data';

export const revalidate = 3600;
const siteUrl = 'https://tu-dominio.com';

export async function GET() {
  const posts = await getAllPosts();
  const projects = await getAllProjects();

  const body = `# ${profile.name} — tu-dominio.com

> ${profile.bio}

Descripción de una línea de qué tipo de contenido ofrece el sitio y para quién.

## Páginas

- [Inicio](${siteUrl}): presentación y resumen.
- [Sobre mí](${siteUrl}/sobre-mi): trayectoria.
- [Proyectos](${siteUrl}/proyectos): listado de proyectos.
- [Blog](${siteUrl}/blog): listado completo de artículos.
- [Contacto](${siteUrl}/contacto)

## Proyectos

${projects.map((p) => `- [${p.title}](${siteUrl}/proyectos/${p.slug})`).join('\n')}

## Posts recientes del blog

${posts.slice(0, 50).map((p) => `- [${p.title}](${siteUrl}/blog/${p.slug}): ${p.excerpt} (tags: ${p.tags.join(', ')})`).join('\n')}
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}
```

`llms.txt` es un estándar emergente (no oficial todavía, pero cada vez más adoptado): un resumen en markdown, legible tanto por humanos como por máquinas, en la raíz del sitio (`/llms.txt`). Complementa —no sustituye— al `sitemap.xml` y al HTML normal.

---

## 9. Optimización de imágenes

- Usa siempre el componente de imagen optimizada del framework (`next/image` en Next.js) en vez de `<img>` a pelo: gestiona automáticamente `srcset`, lazy loading y formatos modernos.
- Configura conversión automática a formatos modernos:

```ts
// next.config.ts
images: {
  formats: ['image/avif', 'image/webp'],
  minimumCacheTTL: 86400,
  remotePatterns: [
    { protocol: 'https', hostname: 'dominio-externo-1.com', pathname: '/**' },
    // añade aquí cada dominio externo del que sirvas imágenes (bancos de imágenes, CDN, etc.)
  ],
},
```

- `alt` descriptivo siempre, nunca vacío ni genérico tipo "imagen1.jpg".
- Si usas imágenes de bancos gratuitos (Pexels, Unsplash...), respeta y muestra el crédito del fotógrafo cuando la licencia lo pida — además de ser buena práctica legal, es una señal más de contenido cuidado:

```tsx
<figcaption className="text-xs text-muted-foreground mt-2 text-right">
  Foto de <a href={image.photographerUrl} target="_blank" rel="noopener noreferrer">{image.photographerName}</a> en Pexels
</figcaption>
```

- Define `width`/`height` (o `sizes`) explícitos para evitar *layout shift* (afecta a Core Web Vitals, que es factor de ranking).

---

## 10. Cabeceras HTTP: seguridad y caché

```ts
// next.config.ts
const nextConfig: NextConfig = {
  poweredByHeader: false, // no reveles el framework innecesariamente
  compress: true,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/:all*(svg|jpg|jpeg|png|webp|avif|woff2)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }, // assets estáticos: caché agresiva de 1 año
        ],
      },
    ];
  },
};
```

Estas cabeceras no son SEO puro, pero SÍ influyen indirectamente: velocidad de carga y señales de sitio seguro/bien construido son factores de ranking y de confianza (E-E-A-T).

---

## 11. Enlazado interno

- **Breadcrumbs** (`<nav aria-label="Breadcrumb">`) en toda página con jerarquía (post → blog → home), reflejados también en JSON-LD (`BreadcrumbList`, sección 3).
- **Contenido relacionado**: en cada post/producto, muestra 2-3 elementos relacionados (por ejemplo, por solapamiento de tags/categorías) con enlace interno. Esto ayuda a que los crawlers descubran todo el contenido y reparte "link equity" internamente.

```ts
// ejemplo de scoring simple por tags en común
export async function getRelatedPosts(post: Post, limit = 3): Promise<Post[]> {
  const candidates = await getPostsByOverlappingTags(post.tags, post.id, limit + 2);
  return candidates
    .map((c) => ({ candidate: c, score: c.tags.filter((t) => post.tags.includes(t)).length }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.candidate);
}
```

- **Filtro por categoría/tag** (`/blog?tag=x`) enlazado desde cada tag del post: crea rutas adicionales indexables que agrupan contenido temáticamente, reforzando la relevancia semántica de esa categoría.

---

## 12. Verificación en buscadores

1. Da de alta el dominio en **Google Search Console**.
2. Usa el método de verificación por meta etiqueta (`verification.google` en la metadata, sección 1.1) o subiendo el archivo HTML de verificación a `/public/`.
3. Envía el sitemap manualmente la primera vez desde Search Console (Sitemaps → añadir `sitemap.xml`).
4. Repite el proceso en **Bing Webmaster Tools** (puede importar directamente la propiedad verificada en Search Console).
5. Revisa periódicamente el informe de "Cobertura"/"Páginas" para detectar errores de rastreo o exclusión no deseada.

---

## 13. Checklist de puesta en marcha para un proyecto nuevo

Sigue este orden al implementar en un proyecto distinto:

1. [ ] Definir `siteUrl` como constante única reutilizada en todos los archivos de SEO.
2. [ ] `metadataBase` + metadata global en el layout raíz (título con template, description, keywords, icons, verification).
3. [ ] JSON-LD raíz (`Person`/`Organization` + `WebSite`) en el layout.
4. [ ] `metadata` (o `generateMetadata`) por cada página estática, con `title`, `description` únicos y `alternates.canonical`.
5. [ ] `generateMetadata` + `generateStaticParams` en cada ruta dinámica (posts, productos...).
6. [ ] JSON-LD específico por tipo de página (tabla de la sección 3.2).
7. [ ] Open Graph + Twitter Card en cada bloque de metadata (imagen 1200×630).
8. [ ] `app/robots.ts` con reglas y referencia al sitemap.
9. [ ] `app/sitemap.ts` combinando páginas estáticas + dinámicas (con `escapeXml` si hay imágenes externas con query params).
10. [ ] `app/manifest.ts`.
11. [ ] `app/feed.xml/route.ts` si hay blog/contenido periódico.
12. [ ] `app/llms.txt/route.ts` (GEO).
13. [ ] `next.config.ts`: `images.formats`, `remotePatterns`, cabeceras de seguridad y caché.
14. [ ] `next/image` en todas las imágenes de contenido, con `alt` descriptivo.
15. [ ] Breadcrumbs visibles + `BreadcrumbList` en JSON-LD en toda página con jerarquía.
16. [ ] Enlazado interno: relacionados por tags/categoría, filtros indexables.
17. [ ] `robots: { index: false }` en páginas privadas (login, admin, dashboard) + añadirlas al `disallow` del `robots.ts`.
18. [ ] Verificación en Google Search Console (y Bing Webmaster Tools) + envío manual del sitemap.
19. [ ] Validar con Rich Results Test y Schema Markup Validator.
20. [ ] (Opcional, si hay blog) Automatizar la generación de contenido con un cron + LLM, cuidando que cada post genere: título único, `excerpt` ≤160 caracteres, 3-5 tags, slug único y una imagen con `alt` — ver sección 14.

---

## 14. (Opcional) Automatización de contenido de blog

Si el proyecto nuevo necesita generar contenido de blog de forma recurrente, este es el patrón que sostiene el SEO on-page de cada post generado automáticamente:

1. Un cron programado (Vercel Cron, GitHub Actions, etc.) llama a un endpoint protegido por secreto (`Authorization: Bearer`).
2. El endpoint elige un tema de un "pool" de temas predefinidos, evitando repetir temas ya usados (comprobando contra el histórico guardado) y comprobando similitud de título con los últimos posts publicados (para no generar contenido casi duplicado).
3. Se le pide a un LLM que devuelva **JSON estricto** con: `title`, `excerpt` (máx. 160 caracteres, pensado para meta description), `contentHtml` (cuerpo del artículo en HTML semántico: `<p>`, `<h3>`, `<ul>/<li>`, `<code>/<pre>`) y `tags` (3-5, cortos, en minúscula).
4. Se busca una imagen de portada relacionada con los tags en un banco de imágenes con API (Pexels, Unsplash) y se guarda también el crédito del autor.
5. Se genera un `slug` único (a partir del título, normalizado sin acentos/caracteres especiales) y se guarda todo en la base de datos.
6. Las páginas del blog leen ese contenido y aplican todo el sistema de metadata/JSON-LD/sitemap descrito en las secciones anteriores automáticamente, sin tocar código cada vez que se publica.

Este patrón es opcional: solo tiene sentido si el proyecto nuevo también necesita publicar contenido de blog de forma recurrente y automatizada. Si el contenido es estático o gestionado manualmente, basta con aplicar las secciones 1-13 a cada página/post según se vaya creando.

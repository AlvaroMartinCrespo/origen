import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Orbit } from "lucide-react";
import { siteConfig } from "@/config/site";
import { pipelineConfig } from "@/config/pipeline";
import { organizationJsonLd, serializeJsonLd } from "@/modules/seo";
import { ThemeToggle } from "@/components/theme-toggle";
import { themeInitializationScript } from "@/lib/theme";
import "./globals.scss";

/** Metadatos base heredados por todas las rutas. */
export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: "Origen | Actualidad con contexto",
    template: "%s | Origen",
  },
  description: siteConfig.description,
  robots: { index: siteConfig.indexingEnabled, follow: true },
};

/** Estructura editorial compartida con navegacion accesible y contenido renderizado en servidor. */
export default function RootLayout({
  children,
}: Readonly<{ /** Ruta activa. */ children: React.ReactNode }>) {
  return (
    <html lang="es" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} />
      </head>
      <body>
        <a className="skip-link" href="#contenido">
          Saltar al contenido
        </a>
        <header className="site-header shell">
          <Link className="wordmark" href="/" aria-label="Origen, inicio">
            <Orbit aria-hidden="true" size={30} />
            origen<span className="brand-dot">.</span>
          </Link>
          <div className="header-actions">
            <nav aria-label="Principal">
              <Link href="/">Publicaciones</Link>
              <Link href="/sobre-origen">
                Sobre Origen <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </nav>
            <ThemeToggle />
          </div>
        </header>
        <main id="contenido" className="shell">
          {children}
        </main>
        <footer className="site-footer shell">
          <div>
            <Link className="footer-brand" href="/">
              origen.
            </Link>
            <p>Actualidad con contexto.</p>
          </div>
          <nav aria-label="Temas">
            {pipelineConfig.topics.map((topic) => (
              <Link key={topic.slug} href={`/tema/${topic.slug}`}>
                {topic.name}
              </Link>
            ))}
          </nav>
          <nav aria-label="Editorial y redes">
            <Link href="/sobre-origen">Política editorial</Link>
            {siteConfig.social.map((profile) => (
              <a
                key={profile.name}
                href={profile.url}
                rel="me noopener noreferrer"
                target="_blank"
              >
                {profile.name}
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            ))}
          </nav>
          <small>Contenido generado con IA. Fuentes a la vista.</small>
        </footer>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(organizationJsonLd()),
          }}
        />
      </body>
    </html>
  );
}

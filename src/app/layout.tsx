import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ArrowUpRight, Orbit } from "lucide-react";
import { siteConfig } from "@/config/site";
import { pipelineConfig } from "@/config/pipeline";
import {
  organizationJsonLd,
  pageMetadata,
  serializeJsonLd,
} from "@/modules/seo";
import { env } from "@/lib/env";
import { ThemeToggle } from "@/components/theme-toggle";
import { CookieConsent } from "@/components/cookie-consent";
import { themeInitializationScript } from "@/lib/theme";
import "./globals.scss";

/** Metadatos base heredados por todas las rutas. */
export const metadata: Metadata = {
  ...pageMetadata("Actualidad con contexto", siteConfig.description, "/"),
  metadataBase: new URL(siteConfig.url),
  title: {
    default: "Origen | Actualidad con contexto",
    template: "%s | Origen",
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  authors: [
    {
      name: siteConfig.author.name,
      url: `${siteConfig.url}${siteConfig.author.path}`,
    },
  ],
  creator: siteConfig.author.name,
  publisher: siteConfig.name,
  category: "science and technology",
  manifest: "/manifest.webmanifest",
  verification: {
    google:
      env.GOOGLE_SITE_VERIFICATION ??
      "02ecTxwLhEvLLweYDRT8tiMl1AnMb0bPHuFJiu4nNjA",
    ...(env.BING_SITE_VERIFICATION
      ? { other: { "msvalidate.01": env.BING_SITE_VERIFICATION } }
      : {}),
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  alternates: {
    canonical: "/",
    types: { "application/rss+xml": "/feed.xml" },
  },
};

/** Colores de la interfaz y viewport adaptable sin deshabilitar zoom. */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#101b18" },
  ],
};

/** Estructura editorial compartida con navegacion accesible y contenido renderizado en servidor. */
export default function RootLayout({
  children,
}: Readonly<{ /** Ruta activa. */ children: React.ReactNode }>) {
  return (
    <html lang="es" data-theme="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: themeInitializationScript }}
        />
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
            <CookieConsent />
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
          <small>
            Contenido generado con IA. Actualidad y futuro con contexto.
          </small>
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

# Origen

Plataforma que genera, publica y conecta automáticamente páginas sobre temas de actualidad, con IA, para atraer tráfico (SEO + GEO) y mover a los visitantes entre páginas.

> Estado: **Fase 0 — Cimientos** (solo estructura de carpetas).

## Stack previsto

Next.js (App Router) + TypeScript · Vercel · Supabase (Postgres) · Gemini Flash-Lite

## Estructura

- `docs/` — documentación y decisiones de arquitectura (`adr/`)
- `supabase/` — migraciones SQL y seed
- `src/app/` — rutas (solo orquestación)
- `src/modules/` — lógica de dominio (discovery, generation, quality, linking, publishing, seo, social, analytics, jobs)
- `src/providers/ai/` — interfaz `AIProvider` y adaptadores
- `src/components/`, `src/lib/`, `src/config/`, `src/types/`
- `tests/`

## Arranque

Pendiente de implementar. Copia `.env.example` a `.env.local` cuando haya código.

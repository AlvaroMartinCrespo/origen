import "server-only";
import { createSign } from "node:crypto";
import { z } from "zod";
import { adminDatabase } from "@/lib/supabase";
import { env } from "@/lib/env";
import { siteConfig } from "@/config/site";

/** Obtiene un token OAuth de solo lectura con la cuenta de servicio autorizada. */
async function searchConsoleToken(): Promise<string> {
  if (!env.GOOGLE_CLIENT_EMAIL || !env.GOOGLE_PRIVATE_KEY)
    throw new Error("Falta configurar la cuenta de servicio de Search Console");
  const issued = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: env.GOOGLE_CLIENT_EMAIL,
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: issued,
      exp: issued + 3600,
    }),
  ).toString("base64url");
  const unsigned = `${header}.${payload}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"), "base64url");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`OAuth HTTP ${response.status}`);
  return z.object({ access_token: z.string() }).parse(await response.json())
    .access_token;
}

/** Importa un lote reintentable de siete dias; conserva cursor y no inventa visitas. */
export async function measureSearchConsole() {
  if (!env.SEARCH_CONSOLE_PROPERTY) return { status: "not-configured" };
  const database = adminDatabase();
  const { data: saved, error: stateError } = await database
    .from("site_settings")
    .select("value")
    .eq("key", "search_console_cursor")
    .maybeSingle();
  if (stateError)
    throw new Error("No se pudo leer el cursor de medicion", {
      cause: stateError,
    });
  const stored = z
    .object({
      start: z.string(),
      end: z.string(),
      offset: z.number().int().nonnegative(),
    })
    .safeParse(saved?.value);
  const end = new Date(Date.now() - 3 * 86400_000).toISOString().slice(0, 10);
  const start = new Date(Date.now() - 9 * 86400_000).toISOString().slice(0, 10);
  const cursor =
    stored.success && stored.data.offset > 0
      ? stored.data
      : { start, end, offset: 0 };
  const token = await searchConsoleToken();
  const response = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(env.SEARCH_CONSOLE_PROPERTY)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate: cursor.start,
        endDate: cursor.end,
        dimensions: ["date", "page"],
        rowLimit: 1000,
        startRow: cursor.offset,
        dataState: "final",
      }),
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!response.ok) throw new Error(`Search Console HTTP ${response.status}`);
  const result = z
    .object({
      rows: z
        .array(
          z.object({
            keys: z.tuple([z.string(), z.string()]),
            clicks: z.number(),
            impressions: z.number(),
            ctr: z.number(),
            position: z.number(),
          }),
        )
        .default([]),
    })
    .parse(await response.json());
  const validRows = result.rows.filter((row) => {
    const url = new URL(row.keys[1]);
    return (
      url.origin === siteConfig.url &&
      /^\/[a-z0-9-]+$/.test(url.pathname) &&
      !url.search &&
      !url.hash
    );
  });
  let imported = 0;
  if (validRows.length) {
    const slugs = [
      ...new Set(
        validRows.map((row) => new URL(row.keys[1]).pathname.slice(1)),
      ),
    ];
    const { data: pages, error: pageError } = await database
      .from("pages")
      .select("id,slug")
      .in("slug", slugs);
    if (pageError)
      throw new Error("No se pudieron resolver las paginas de metricas", {
        cause: pageError,
      });
    const pageIds = new Map(
      z
        .array(z.object({ id: z.string().uuid(), slug: z.string() }))
        .parse(pages)
        .map((page) => [page.slug, page.id]),
    );
    const metrics = validRows.flatMap((row) => {
      const pageId = pageIds.get(new URL(row.keys[1]).pathname.slice(1));
      return pageId
        ? [
            {
              page_id: pageId,
              date: row.keys[0],
              impressions: row.impressions,
              clicks: row.clicks,
              ctr: row.ctr,
              position: row.position,
            },
          ]
        : [];
    });
    if (metrics.length) {
      const { error } = await database
        .from("metrics_daily")
        .upsert(metrics, { onConflict: "page_id,date" });
      if (error)
        throw new Error("No se pudieron guardar las metricas", {
          cause: error,
        });
    }
    imported = metrics.length;
  }
  const next = {
    ...cursor,
    offset: result.rows.length === 1000 ? cursor.offset + 1000 : 0,
  };
  const { error } = await database
    .from("site_settings")
    .upsert({ key: "search_console_cursor", value: next });
  if (error)
    throw new Error("No se pudo guardar el cursor de medicion", {
      cause: error,
    });
  return { status: next.offset ? "partial" : "completed", imported, ...next };
}

import "server-only";
import Parser from "rss-parser";
import { z } from "zod";
import { pipelineConfig } from "@/config/pipeline";
import { adminDatabase } from "@/lib/supabase";
import { similarity, slugify } from "@/lib/text";
import { enqueueGeneration } from "@/modules/jobs";
import {
  fetchSourceText,
  retrieveSource,
  sourceUrl,
  selectSourcePair,
} from "./sources";

export { retrieveSource, sourceUrl } from "./sources";

/** Descubre candidatos RSS, deduplica y encola un tema como maximo por ejecucion. */
export async function discoverTopics() {
  const database = adminDatabase();
  const { data: pages, error: pageError } = await database
    .from("pages")
    .select("title")
    .neq("status", "archived")
    .order("created_at", { ascending: false })
    .limit(500);
  if (pageError)
    throw new Error("No se pudo consultar la deduplicacion", {
      cause: pageError,
    });
  const titles = z
    .array(z.object({ title: z.string() }))
    .parse(pages)
    .map((page) => page.title);
  const parser = new Parser();
  let discovered = 0;
  const errors: string[] = [];
  for (const feed of pipelineConfig.feeds) {
    try {
      const parsed = await parser.parseString(await fetchSourceText(feed.url));
      for (const item of parsed.items.slice(0, pipelineConfig.discoveryLimit)) {
        if (!item.title || item.title.length < 12 || !item.link) continue;
        const url = sourceUrl(item.link).href;
        const date = Date.parse(item.isoDate ?? item.pubDate ?? "");
        if (
          !Number.isFinite(date) ||
          date > Date.now() ||
          Date.now() - date > 7 * 86400_000
        )
          continue;
        if (
          titles.some(
            (title) =>
              similarity(title, item.title!) >=
              pipelineConfig.duplicateThreshold,
          )
        )
          continue;
        const { error } = await database.from("topic_candidates").upsert(
          {
            slug: slugify(item.title),
            title: item.title.slice(0, 200),
            source: feed.name,
            source_url: url,
            topic_slug: feed.topic,
            score: Math.max(0, 100 - ((Date.now() - date) / 86400_000) * 10),
          },
          { onConflict: "source_url", ignoreDuplicates: true },
        );
        if (error) {
          errors.push(`${feed.name}: candidato no guardado`);
          continue;
        }
        discovered += 1;
      }
    } catch {
      errors.push(`${feed.name}: fuente no disponible o no autorizada`);
    }
  }
  const { data: candidates, error: candidateError } = await database
    .from("topic_candidates")
    .select("id,title,topic_slug,source_url")
    .eq("status", "discovered")
    .order("score", { ascending: false })
    .limit(100);
  if (candidateError)
    throw new Error("No se pudo consultar candidatos", {
      cause: candidateError,
    });
  const pair = selectSourcePair(
    z
      .array(
        z.object({
          id: z.string().uuid(),
          title: z.string(),
          topic_slug: z.string(),
          source_url: z.string(),
        }),
      )
      .parse(candidates),
  );
  if (!pair)
    return {
      discovered,
      queued: 0,
      status: "awaiting-related-sources",
      errors,
    };
  const [candidate, secondary] = pair;
  try {
    const sources = await Promise.all(
      pair.map((entry) => retrieveSource(entry.source_url)),
    );
    await enqueueGeneration(candidate.title, candidate.topic_slug, sources);
    const { error } = await database
      .from("topic_candidates")
      .update({ status: "queued" })
      .in("id", [candidate.id, secondary.id]);
    if (error) throw error;
    return { discovered, queued: 1, errors };
  } catch {
    const { error } = await database
      .from("topic_candidates")
      .update({ status: "rejected" })
      .eq("id", candidate.id);
    if (error)
      throw new Error("No se pudo registrar el candidato rechazado", {
        cause: error,
      });
    return {
      discovered,
      queued: 0,
      errors: [
        ...errors,
        "Candidato sin material suficiente; requiere inspeccion",
      ],
    };
  }
}

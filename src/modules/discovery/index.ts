import "server-only";
import { randomUUID } from "node:crypto";
import Parser from "rss-parser";
import { z } from "zod";
import { pipelineConfig } from "@/config/pipeline";
import { adminDatabase, documentKey } from "@/lib/firebase";
import { similarity, slugify } from "@/lib/text";
import { logError, logInfo, logWarn } from "@/lib/logger";
import { enqueueGeneration } from "@/modules/jobs";
import { existingTitles } from "@/modules/jobs/storage";
import { fetchSourceText, retrieveSource, sourceUrl } from "./sources";

export { retrieveSource, sourceUrl } from "./sources";

/**
 * Reune fuentes recientes para que Gemini elija el asunto, titulo y categoria.
 * @param manual Omite la reserva diaria para una solicitud autenticada del admin.
 * @returns Descubrimiento, estado y slug del trabajo autonomo encolado, si existe.
 */
export async function discoverTopics(manual = false) {
  const database = adminDatabase();
  const today = new Date().toISOString().slice(0, 10);
  if (
    !manual &&
    (await database.doc("site_settings/daily_discovery").get()).get("date") ===
      today
  ) {
    return { discovered: 0, queued: 0, status: "already-queued", errors: [] };
  }
  const titles = await existingTitles();
  const parser = new Parser();
  let discovered = 0;
  const errors: string[] = [];
  await Promise.all(
    pipelineConfig.feeds.map(async (feed) => {
      try {
        const parsed = await parser.parseString(
          await fetchSourceText(feed.url),
        );
        for (const item of parsed.items.slice(
          0,
          pipelineConfig.discoveryLimit,
        )) {
          if (!item.title || item.title.length < 12 || !item.link) continue;
          const title = item.title;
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
          const reference = database
            .collection("topic_candidates")
            .doc(documentKey(url));
          const inserted = await database.runTransaction(
            async (transaction) => {
              if ((await transaction.get(reference)).exists) return false;
              transaction.create(reference, {
                id: reference.id,
                status: "discovered",
                created_at: new Date().toISOString(),
                slug: slugify(title),
                title: title.slice(0, 200),
                source: feed.name,
                source_url: url,
                topic_slug: feed.topic,
                score: Math.max(
                  0,
                  100 - ((Date.now() - date) / 86400_000) * 10,
                ),
              });
              return true;
            },
          );
          if (inserted) discovered += 1;
        }
      } catch (error) {
        logError("discovery", error, { feed: feed.name, url: feed.url });
        errors.push(`${feed.name}: fuente no disponible o no autorizada`);
      }
    }),
  );
  const candidates = await database
    .collection("topic_candidates")
    .where("status", "==", "discovered")
    .orderBy("score", "desc")
    .limit(100)
    .get();
  const available = z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        topic_slug: z.string(),
        source_url: z.string(),
        created_at: z.string(),
      }),
    )
    .parse(
      candidates.docs.map((candidate) => ({
        ...candidate.data(),
        id: candidate.id,
      })),
    )
    .filter(
      (candidate) =>
        Date.parse(candidate.created_at) >= Date.now() - 7 * 86400_000 &&
        !titles.some(
          (title) =>
            similarity(title, candidate.title) >=
            pipelineConfig.duplicateThreshold,
        ),
    );
  const selected = available
    .filter((entry) => !entry.source_url.startsWith("https://news.google.com/"))
    .slice(0, 6);
  const results = await Promise.allSettled(
    selected.map((entry) => retrieveSource(entry.source_url)),
  );
  const sources = results.flatMap((result, index) => {
    if (result.status === "fulfilled") return [result.value];
    logError("discovery", result.reason, {
      sourceUrl: selected[index].source_url,
      stage: "descarga de fuente",
    });
    return [];
  });
  logInfo("discovery", "Fuentes recuperadas", {
    feeds: pipelineConfig.feeds.length,
    feedErrors: errors.length,
    newCandidates: discovered,
    candidatesAvailable: available.length,
    sourcesRetrieved: sources.length,
    sourcesFailed: selected.length - sources.length,
  });
  if (!sources.length)
    logWarn(
      "discovery",
      "Ninguna fuente utilizable; se generara un analisis sin fuentes recientes",
    );
  const result = await enqueueGeneration(
    `Seleccion editorial de actualidad (${manual ? randomUUID() : today})`,
    "actualidad",
    sources,
    manual ? undefined : today,
  );
  return {
    discovered,
    queued: Number(result.queued),
    slug: result.queued ? result.slug : undefined,
    status: sources.length ? "current-topic" : "future-analysis",
    errors,
  };
}

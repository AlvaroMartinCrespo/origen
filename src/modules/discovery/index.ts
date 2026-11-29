import "server-only";
import Parser from "rss-parser";
import { z } from "zod";
import { pipelineConfig } from "@/config/pipeline";
import { adminDatabase, documentKey } from "@/lib/firebase";
import { similarity, slugify } from "@/lib/text";
import { enqueueGeneration } from "@/modules/jobs";
import { existingTitles } from "@/modules/jobs/storage";
import {
  fetchSourceText,
  retrieveSource,
  sourceUrl,
  selectSourcePair,
} from "./sources";

export { retrieveSource, sourceUrl } from "./sources";

/** Descubre actualidad y reserva un tema diario; sin candidatos prepara un analisis de futuro. */
export async function discoverTopics() {
  const database = adminDatabase();
  const today = new Date().toISOString().slice(0, 10);
  if (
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
      } catch {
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
  const candidate = available[0];
  if (candidate) {
    const pair = selectSourcePair(available);
    const selected = pair?.[0].id === candidate.id ? pair : [candidate];
    const results = await Promise.allSettled(
      selected
        .filter(
          (entry) => !entry.source_url.startsWith("https://news.google.com/"),
        )
        .map((entry) => retrieveSource(entry.source_url)),
    );
    const sources = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    const result = await enqueueGeneration(
      candidate.title,
      candidate.topic_slug,
      sources,
      today,
    );
    const batch = database.batch();
    for (const entry of selected) {
      batch.update(database.collection("topic_candidates").doc(entry.id), {
        status: "queued",
      });
    }
    await batch.commit();
    if (result.queued)
      return {
        discovered,
        queued: 1,
        status: sources.length ? "current-topic" : "analysis",
        errors,
      };
  }
  const topic =
    pipelineConfig.topics[
      Math.floor(Date.now() / 86400_000) % pipelineConfig.topics.length
    ];
  const fallback = await enqueueGeneration(
    `${topic.name}: un avance que podria transformar el futuro (${today})`,
    topic.slug,
    [],
    today,
  );
  return {
    discovered,
    queued: Number(fallback.queued),
    status: "future-analysis",
    errors,
  };
}

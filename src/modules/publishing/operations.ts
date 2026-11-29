import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminDatabase } from "@/lib/firebase";
import { pipelineConfig } from "@/config/pipeline";
import { canPublishAutomatically } from "@/modules/quality";
import { logInfo, logWarn } from "@/lib/logger";

/**
 * Publica contenido apto y renueva sus rutas publicas.
 * @param pageId Articulo manual opcional, independiente del limite diario automatico.
 * @returns Numero de articulos publicados, como maximo uno.
 */
export async function publishDuePages(pageId?: string) {
  const database = adminDatabase();
  const pages = await database.runTransaction(async (transaction) => {
    const now = new Date().toISOString();
    const dailyReference = database.doc("site_settings/daily_publication");
    const today = now.slice(0, 10);
    if (
      !pageId &&
      (await transaction.get(dailyReference)).get("date") === today
    )
      return [];
    const requested = pageId
      ? await transaction.get(database.collection("pages").doc(pageId))
      : null;
    const scheduled = pageId
      ? {
          docs:
            requested?.exists &&
            requested.get("status") === "scheduled" &&
            requested.get("scheduled_at") <= now
              ? [requested]
              : [],
        }
      : await transaction.get(
          database
            .collection("pages")
            .where("status", "==", "scheduled")
            .where("scheduled_at", "<=", now)
            .orderBy("scheduled_at")
            .limit(5),
        );
    const published: { slug: string; topic_slug: string }[] = [];
    const sentToReview: { slug: string; reason: string }[] = [];
    for (const document of scheduled.docs) {
      if (published.length) break;
      const page = z
        .object({
          slug: z.string(),
          topic_slug: z.string(),
          quality_score: z.number(),
          quality_checks: z.array(
            z.object({
              check: z.string(),
              passed: z.boolean(),
              details: z.string(),
            }),
          ),
          last_reviewed_at: z.string().nullable(),
          auto_publish: z.boolean(),
          content: z.object({ sensitive: z.boolean() }),
          published_at: z.string().nullable(),
        })
        .parse(document.data());
      const structural =
        ["schema", "structure", "sources", "duplicate"].every((name) =>
          page.quality_checks.some(
            (check) => check.check === name && check.passed,
          ),
        ) &&
        page.quality_checks.some((check) => check.check === "sensitive") &&
        !page.quality_checks.some(
          (check) => !check.passed && check.check !== "sensitive",
        );
      const automatic =
        pipelineConfig.automaticPublishing &&
        page.auto_publish &&
        !page.content.sensitive &&
        canPublishAutomatically(page.quality_checks, page.quality_score);
      if (!automatic && !(page.last_reviewed_at && structural)) {
        sentToReview.push({
          slug: page.slug,
          reason: page.last_reviewed_at
            ? "fallan controles estructurales"
            : "no cumple la publicacion automatica y no tiene revision humana",
        });
        transaction.update(document.ref, {
          status: "review",
          auto_publish: false,
          scheduled_at: null,
          updated_at: now,
        });
        continue;
      }
      transaction.update(document.ref, {
        status: "published",
        published_at: page.published_at ?? now,
        updated_at: now,
      });
      published.push({ slug: page.slug, topic_slug: page.topic_slug });
    }
    if (published.length && !pageId)
      transaction.set(dailyReference, {
        date: today,
        slug: published[0].slug,
        published_at: now,
      });
    if (sentToReview.length)
      logWarn("publishing", "Articulos devueltos a revision", { sentToReview });
    return published;
  });
  logInfo("publishing", "Publicacion ejecutada", {
    manualPageId: pageId,
    published: pages.map((page) => page.slug),
  });
  for (const page of pages) {
    revalidatePath(`/${page.slug}`);
    revalidatePath(`/tema/${page.topic_slug}`);
  }
  if (pages.length) {
    revalidatePath("/", "layout");
    revalidatePath("/sitemap.xml");
    revalidatePath("/feed.xml");
    revalidatePath("/llms.txt");
  }
  return { published: pages.length };
}

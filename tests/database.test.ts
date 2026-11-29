import { randomUUID, generateKeyPairSync } from "node:crypto";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { articleFixture, sourceFixtures } from "./fixtures";

/** Proveedor y descargas simulados; la base de datos si es el emulador oficial. */
const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  feed: vi.fn(),
  source: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/providers/ai", () => ({
  getAIProvider: () => ({
    name: "gemini",
    limits: { requestsPerMinute: 2, requestsPerDay: 10 },
    generate: mocks.generate,
  }),
}));
vi.mock("@/modules/discovery/sources", async (original) => ({
  ...(await original<typeof import("@/modules/discovery/sources")>()),
  fetchSourceText: mocks.feed,
  retrieveSource: mocks.source,
}));
vi.mock("@/lib/monitoring/bots-monitor", () => ({
  monitoredOperation: async (
    _action: string,
    operation: () => Promise<unknown>,
  ) => operation(),
}));

import { adminDatabase, documentKey } from "@/lib/firebase";
import { env } from "@/lib/env";
import { siteConfig } from "@/config/site";
import { enqueueGeneration, runGenerationJob } from "@/modules/jobs";
import {
  claimGenerationJob,
  completeGeneration,
  reserveAIRequest,
  updateClaimedJob,
} from "@/modules/jobs/storage";
import { evaluateQuality } from "@/modules/quality";
import { publishDuePages } from "@/modules/publishing/operations";
import {
  approveReviewedPage,
  archiveReviewedPage,
  getAdminDashboard,
} from "@/modules/publishing/admin";
import {
  getPublishedPage,
  getPublishedPages,
  getSitemapPages,
  getLinkedPages,
} from "@/modules/publishing";
import { discoverTopics } from "@/modules/discovery";
import { measureSearchConsole } from "@/modules/analytics";

/** Las pruebas destructivas solo se permiten en el emulador local y este proyecto ficticio. */
const emulator = process.env.FIRESTORE_EMULATOR_HOST;

describe.skipIf(!emulator)("Firestore: pipeline y publicacion diaria", () => {
  beforeAll(() => {
    if (
      !emulator ||
      !/^(127\.0\.0\.1|localhost):\d+$/.test(emulator) ||
      env.FIREBASE_PROJECT_ID !== "demo-origen-tests"
    ) {
      throw new Error(
        "Las pruebas requieren un emulador local y FIREBASE_PROJECT_ID=demo-origen-tests",
      );
    }
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    const response = await fetch(
      `http://${emulator}/emulator/v1/projects/demo-origen-tests/databases/(default)/documents`,
      { method: "DELETE" },
    );
    if (!response.ok) throw new Error("No se pudo limpiar el emulador");
    mocks.generate.mockReset().mockResolvedValue({
      content: articleFixture(),
      inputTokens: 10,
      outputTokens: 20,
    });
    mocks.feed.mockReset();
    mocks.source.mockReset().mockImplementation(async (url: string) => ({
      ...sourceFixtures[url.includes("esa.int") ? 1 : 0],
      url,
    }));
  }, 30000);

  afterAll(async () => {
    await adminDatabase().terminate();
  });

  it("deduplica dos encolados concurrentes del mismo tema", async () => {
    await Promise.all(
      [1, 2].map(() =>
        enqueueGeneration(articleFixture().title, "espacio", sourceFixtures),
      ),
    );
    expect(
      (await adminDatabase().collection("generation_jobs").get()).size,
    ).toBe(1);
  }, 20000);

  it("reclama una sola vez y cerca a los workers caducados", async () => {
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    const claims = await Promise.all([
      claimGenerationJob(),
      claimGenerationJob(),
    ]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    const original = claims.find((claim) => claim !== null)!;
    await adminDatabase()
      .collection("generation_jobs")
      .doc(original.id)
      .update({ locked_at: new Date(Date.now() - 660_000).toISOString() });
    const replacement = (await claimGenerationJob())!;
    expect(replacement.claim_token).not.toBe(original.claim_token);
    expect(await updateClaimedJob(original, { status: "failed" })).toBe(false);
    await expect(reserveAIRequest(original, 2, 10)).rejects.toThrow(
      "Reclamacion caducada",
    );
    await expect(
      completeGeneration(original, {
        slug: "obsoleto",
        topicSlug: "espacio",
        content: articleFixture(),
        sources: sourceFixtures,
        quality: evaluateQuality(articleFixture(), sourceFixtures, []),
      }),
    ).rejects.toThrow("Reclamacion caducada");
  }, 20000);

  it("serializa las reservas globales y no excede cuota con concurrencia", async () => {
    await enqueueGeneration(
      "Exploracion de planetas lejanos",
      "espacio",
      sourceFixtures,
    );
    await enqueueGeneration(
      "Observacion del cielo nocturno",
      "espacio",
      sourceFixtures,
    );
    const first = (await claimGenerationJob())!;
    const second = (await claimGenerationJob())!;
    const reservations = await Promise.all([
      reserveAIRequest(first, 1, 1),
      reserveAIRequest(second, 1, 1),
    ]);
    expect(reservations.filter(Boolean)).toHaveLength(1);
    expect((await adminDatabase().collection("ai_usage").get()).size).toBe(1);
    expect(mocks.generate).not.toHaveBeenCalled();
  }, 20000);

  it("genera, programa y publica exactamente una vez sin revision humana ficticia", async () => {
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    const generated = await runGenerationJob();
    expect(generated).toMatchObject({ status: "scheduled", score: 100 });
    if (!("pageId" in generated)) throw new Error("Falta el articulo generado");
    const reference = adminDatabase().collection("pages").doc(generated.pageId);
    const scheduled = (await reference.get()).data()!;
    expect(scheduled.last_reviewed_at).toBeNull();
    expect(scheduled.reviewed_by).toBeNull();
    expect(scheduled.page_sources[0]).not.toHaveProperty("text");
    expect((await reference.collection("revisions").get()).size).toBe(1);
    expect(await getPublishedPage(scheduled.slug)).toBeNull();
    const results = await Promise.all([publishDuePages(), publishDuePages()]);
    expect(results.reduce((total, result) => total + result.published, 0)).toBe(
      1,
    );
    const published = await getPublishedPage(scheduled.slug);
    expect(published?.id).toBe(generated.pageId);
    expect(published?.lastReviewedAt).toBeNull();
    expect(await publishDuePages()).toEqual({ published: 0 });
    expect((await getPublishedPage(scheduled.slug))?.publishedAt).toBe(
      published?.publishedAt,
    );
    expect((await getAdminDashboard()).pages).toHaveLength(1);
  }, 20000);

  it.each(["sensitive", "sources", "duplicate"])(
    "mantiene en revision el contenido que falla %s",
    async (failure) => {
      const content = {
        ...articleFixture(),
        sensitive: failure === "sensitive",
      };
      mocks.generate.mockResolvedValue({
        content,
        inputTokens: 10,
        outputTokens: 20,
      });
      if (failure === "duplicate") {
        await adminDatabase().collection("pages").doc(randomUUID()).set({
          title: content.title,
          status: "review",
          created_at: new Date().toISOString(),
        });
      }
      await enqueueGeneration(
        content.title,
        "espacio",
        failure === "sources" ? sourceFixtures.slice(0, 1) : sourceFixtures,
      );
      expect(await runGenerationJob()).toMatchObject({ status: "review" });
      expect(await publishDuePages()).toEqual({ published: 0 });
      expect((await getPublishedPages()).articles).toEqual([]);
    },
  );

  it("publica una sola entrada diaria aunque haya varias programadas y cron simultaneos", async () => {
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    const result = await runGenerationJob();
    if (!("pageId" in result)) throw new Error("Falta el articulo generado");
    const page = (
      await adminDatabase().doc(`pages/${result.pageId}`).get()
    ).data()!;
    const otherId = randomUUID();
    await adminDatabase()
      .doc(`pages/${otherId}`)
      .set({ ...page, id: otherId, slug: "otra-entrada-diaria" });

    const publications = await Promise.all([
      publishDuePages(),
      publishDuePages(),
    ]);
    expect(
      publications.reduce(
        (total, publication) => total + publication.published,
        0,
      ),
    ).toBe(1);
    expect(await publishDuePages()).toEqual({ published: 0 });
    expect(
      (
        await adminDatabase()
          .collection("pages")
          .where("status", "==", "scheduled")
          .get()
      ).size,
    ).toBe(1);
    await adminDatabase()
      .doc("site_settings/daily_publication")
      .update({ date: "2020-01-01" });
    expect(await publishDuePages()).toEqual({ published: 1 });
  }, 20000);

  it("recomprueba controles al publicar y devuelve a revision los invalidos", async () => {
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    const result = await runGenerationJob();
    if (!("pageId" in result)) throw new Error("Falta el articulo generado");
    const reference = adminDatabase().collection("pages").doc(result.pageId);
    await reference.update({ quality_checks: [] });
    expect(await publishDuePages()).toEqual({ published: 0 });
    expect((await reference.get()).get("status")).toBe("review");
  });

  it("permite revision humana explicita para un tema sensible", async () => {
    mocks.generate.mockResolvedValue({
      content: { ...articleFixture(), sensitive: true },
      inputTokens: 10,
      outputTokens: 20,
    });
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    const result = await runGenerationJob();
    if (!("pageId" in result)) throw new Error("Falta el articulo generado");
    expect(result.status).toBe("review");
    expect(await approveReviewedPage(result.pageId, "Editor de pruebas")).toBe(
      true,
    );
    expect(await publishDuePages()).toEqual({ published: 1 });
    expect(
      (await adminDatabase().collection("pages").doc(result.pageId).get()).get(
        "reviewed_by",
      ),
    ).toBe("Editor de pruebas");
  });

  it("excluye borradores y fechas futuras; archivar retira catalogo, relacionados y sitemap", async () => {
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    const result = await runGenerationJob();
    if (!("pageId" in result)) throw new Error("Falta el articulo generado");
    await publishDuePages();
    const document = (
      await adminDatabase().collection("pages").doc(result.pageId).get()
    ).data()!;
    const otherId = randomUUID();
    const futureId = randomUUID();
    await adminDatabase()
      .collection("pages")
      .doc(otherId)
      .set({ ...document, id: otherId, slug: "otra" });
    await adminDatabase()
      .collection("pages")
      .doc(randomUUID())
      .set({ ...document, slug: "privada", status: "review" });
    await adminDatabase()
      .collection("pages")
      .doc(futureId)
      .set({
        ...document,
        id: futureId,
        slug: "futura",
        published_at: new Date(Date.now() + 86400_000).toISOString(),
      });
    await adminDatabase()
      .collection("page_slugs")
      .doc(documentKey("futura"))
      .set({ page_id: futureId });
    expect(await getPublishedPage("futura")).toBeNull();
    expect((await getPublishedPages(1, "espacio")).articles).toHaveLength(2);
    expect(await getSitemapPages()).toHaveLength(2);
    expect(
      (await getLinkedPages(result.pageId)).map((article) => article.id),
    ).toEqual([otherId]);
    await archiveReviewedPage(otherId);
    expect((await getPublishedPages()).articles).toHaveLength(1);
    expect(await getLinkedPages(result.pageId)).toEqual([]);
    expect(await getSitemapPages()).toHaveLength(1);
  });

  it("registra un fallo del proveedor y conserva el reintento sin crear publicaciones", async () => {
    mocks.generate.mockRejectedValue(new Error("Proveedor no disponible"));
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    expect(await runGenerationJob()).toMatchObject({
      status: "retry-or-failed",
    });
    const jobs = await adminDatabase().collection("generation_jobs").get();
    expect(jobs.docs[0].get("status")).toBe("pending");
    expect(jobs.docs[0].get("attempts")).toBe(1);
    expect((await adminDatabase().collection("pages").get()).empty).toBe(true);
    expect((await adminDatabase().collection("ai_usage").get()).size).toBe(1);
  });

  it("aplaza sin consumir intento cuando no hay cuota disponible", async () => {
    const database = adminDatabase();
    await database.doc("site_settings/ai_budget").set({
      reservations: Array.from({ length: 10 }, (_, index) => ({
        id: `used-${index}`,
        created_at: new Date().toISOString(),
      })),
    });
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);

    expect(await runGenerationJob()).toEqual({ status: "deferred" });
    const jobs = await database.collection("generation_jobs").get();
    expect(jobs.docs[0].data()).toMatchObject({
      status: "pending",
      attempts: 0,
    });
    expect((await database.collection("ai_usage").get()).empty).toBe(true);
    expect((await database.collection("pages").get()).empty).toBe(true);
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("conserva la cuota por minuto al cambiar de dia UTC", async () => {
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    const job = (await claimGenerationJob())!;
    await adminDatabase()
      .doc("site_settings/ai_budget")
      .set({
        reservations: [
          { id: "previous-day", created_at: "2030-01-01T23:59:50.000Z" },
        ],
      });
    expect(
      await reserveAIRequest(job, 1, 1, () =>
        Date.parse("2030-01-02T00:00:10.000Z"),
      ),
    ).toBeNull();
    expect(
      await reserveAIRequest(job, 1, 1, () =>
        Date.parse("2030-01-02T00:01:00.000Z"),
      ),
    ).toEqual(expect.any(String));
    expect((await adminDatabase().collection("ai_usage").get()).size).toBe(1);
  });

  it("recorre mas de un lote de sitemap sin omitir documentos", async () => {
    const database = adminDatabase();
    const date = "2025-01-01T00:00:00.000Z";
    const entries = Array.from({ length: 501 }, (_, index) => ({
      id: `page-${String(index).padStart(3, "0")}`,
      slug: `sitemap-${index}`,
    }));
    for (let offset = 0; offset < entries.length; offset += 450) {
      const batch = database.batch();
      for (const entry of entries.slice(offset, offset + 450)) {
        batch.set(database.doc(`pages/${entry.id}`), {
          slug: entry.slug,
          topic_slug: "espacio",
          status: "published",
          published_at: date,
          updated_at: date,
        });
      }
      await batch.commit();
    }

    const pages = await getSitemapPages();
    expect(pages).toHaveLength(501);
    expect(new Set(pages.map((page) => page.slug)).size).toBe(501);
  });

  it("deniega lecturas directas anonimas aunque Firebase Admin pueda leer", async () => {
    await adminDatabase()
      .doc("site_settings/private")
      .set({ secret: "test-only" });
    const response = await fetch(
      `http://${emulator}/v1/projects/demo-origen-tests/databases/(default)/documents/site_settings/private`,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain("test-only");
    expect(
      (await adminDatabase().doc("site_settings/private").get()).exists,
    ).toBe(true);
  });

  it("descubre y deduplica candidatos RSS persistidos en Firestore", async () => {
    const items = sourceFixtures
      .map(
        (source, index) =>
          `<item><title>Exploracion de nuevos planetas del sistema solar ${index}</title><link>${source.url}</link><pubDate>${new Date().toUTCString()}</pubDate></item>`,
      )
      .join("");
    mocks.feed.mockResolvedValue(
      `<?xml version="1.0"?><rss version="2.0"><channel><title>Prueba</title>${items}</channel></rss>`,
    );
    expect(await discoverTopics()).toMatchObject({
      discovered: 2,
      queued: 1,
      errors: [],
    });
    expect(
      (await adminDatabase().collection("generation_jobs").get()).size,
    ).toBe(1);
    expect(await discoverTopics()).toMatchObject({ discovered: 0, queued: 0 });
  });

  it("reserva un solo analisis diario aunque fallen todos los feeds", async () => {
    mocks.feed.mockRejectedValue(new Error("Sin conexion"));
    const results = await Promise.all([discoverTopics(), discoverTopics()]);
    expect(results.reduce((total, result) => total + result.queued, 0)).toBe(1);
    const jobs = await adminDatabase().collection("generation_jobs").get();
    expect(jobs.size).toBe(1);
    expect(jobs.docs[0].get("payload.sources")).toEqual([]);
    expect(await discoverTopics()).toMatchObject({
      queued: 0,
      status: "already-queued",
    });
  }, 20000);

  it("publica un tema actual aunque no pueda descargar sus fuentes", async () => {
    mocks.feed.mockResolvedValue(
      `<?xml version="1.0"?><rss version="2.0"><channel><title>Actualidad</title><item><title>Un avance importante en la exploracion de planetas</title><link>https://www.nasa.gov/noticia</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`,
    );
    mocks.source.mockRejectedValue(new Error("Fuente no disponible"));
    const content = articleFixture();
    content.sections = content.sections.map((section) => ({
      ...section,
      sourceUrls: [],
    }));
    mocks.generate.mockResolvedValue({
      content,
      inputTokens: 10,
      outputTokens: 20,
    });

    expect(await discoverTopics()).toMatchObject({
      queued: 1,
      status: "analysis",
    });
    expect(await runGenerationJob()).toMatchObject({ status: "scheduled" });
    expect(mocks.generate).toHaveBeenCalledWith(
      expect.objectContaining({ intent: "analizar", sources: [] }),
    );
    expect(await publishDuePages()).toEqual({ published: 1 });
    const pages = await getPublishedPages();
    expect(pages.articles).toHaveLength(1);
    expect(pages.articles[0].sources).toEqual([]);
  });

  it("persiste metricas y cursor de Search Console de forma idempotente", async () => {
    await enqueueGeneration(articleFixture().title, "espacio", sourceFixtures);
    const result = await runGenerationJob();
    if (!("pageId" in result)) throw new Error("Falta el articulo generado");
    await publishDuePages();
    const page = (
      await adminDatabase().collection("pages").doc(result.pageId).get()
    ).data()!;
    const previous = {
      GOOGLE_CLIENT_EMAIL: env.GOOGLE_CLIENT_EMAIL,
      GOOGLE_PRIVATE_KEY: env.GOOGLE_PRIVATE_KEY,
      SEARCH_CONSOLE_PROPERTY: env.SEARCH_CONSOLE_PROPERTY,
    };
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) =>
        String(input).includes("oauth2.googleapis.com")
          ? Response.json({ access_token: "test-token" })
          : Response.json({
              rows: [
                {
                  keys: ["2026-01-01", `${siteConfig.url}/${page.slug}`],
                  clicks: 1,
                  impressions: 10,
                  ctr: 0.1,
                  position: 2,
                },
              ],
            }),
      );
    try {
      env.GOOGLE_CLIENT_EMAIL = "test@example.test";
      env.GOOGLE_PRIVATE_KEY = privateKey;
      env.SEARCH_CONSOLE_PROPERTY = "sc-domain:example.test";
      expect(await measureSearchConsole()).toMatchObject({
        imported: 1,
        status: "completed",
      });
      expect(await measureSearchConsole()).toMatchObject({ imported: 1 });
      expect(
        (await adminDatabase().collection("metrics_daily").get()).size,
      ).toBe(1);
      expect(
        (
          await adminDatabase()
            .collection("site_settings")
            .doc("search_console_cursor")
            .get()
        ).get("value.offset"),
      ).toBe(0);
    } finally {
      Object.assign(env, previous);
      fetchMock.mockRestore();
    }
  });
});

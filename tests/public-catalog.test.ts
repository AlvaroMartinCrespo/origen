import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { textArticleFixture } from "./fixtures";

const mocks = vi.hoisted(() => ({ collection: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase", () => ({ hasDatabase: true, adminDatabase: () => ({ collection: mocks.collection }), documentKey: (key: string) => key }));
vi.mock("@/modules/publishing/operations", () => ({ publishDuePages: vi.fn(), publishPageNow: vi.fn() }));
vi.mock("@/modules/publishing/admin", () => ({ getAdminDashboard: vi.fn(), getAdminPages: vi.fn(), getAdminJobs: vi.fn(), getReviewPage: vi.fn(), archiveReviewedPage: vi.fn() }));
import { getPublishedPages } from "@/modules/publishing";

const all = Array.from({ length: 130 }, (_, index) => {
  const row = {
    slug: `articulo-${index}`, topic_slug: index % 9 === 0 ? "demografia" : "ciencia",
    status: "published", published_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
    last_reviewed_at: null, page_sources: [], content: textArticleFixture(),
  };
  return { id: randomUUID(), data: () => row, get: (key: keyof typeof row) => row[key] };
});
let topicError: Error | undefined;
interface MockQuery {
  where(field: string, operator: string, value: string): MockQuery;
  orderBy(): MockQuery;
  offset(value: number): MockQuery;
  limit(value: number): MockQuery;
  startAfter(doc: (typeof all)[number]): MockQuery;
  get(): Promise<{ docs: typeof all; size: number }>;
}
function query(topic?: string, offset = 0, limit = all.length): MockQuery {
  return {
    where: (field: string, _operator: string, value: string) => query(field === "topic_slug" ? value : topic, offset, limit),
    orderBy: () => query(topic, offset, limit),
    offset: (value: number) => query(topic, value, limit),
    limit: (value: number) => query(topic, offset, value),
    startAfter: (doc: (typeof all)[number]) => query(topic, all.indexOf(doc) + 1, limit),
    get: async () => {
      if (topic && topicError) throw topicError;
      const docs = all.filter((doc) => !topic || doc.get("topic_slug") === topic).slice(offset, offset + limit);
      return { docs, size: docs.length };
    },
  };
}
beforeEach(() => { topicError = undefined; mocks.collection.mockImplementation(() => query()); });

describe("catalogo publico", () => {
  it("mantiene el orden y el tamano de la portada", async () => {
    expect((await getPublishedPages(1, undefined, 3)).articles.map((article) => article.slug)).toEqual(["articulo-0", "articulo-1", "articulo-2"]);
    expect((await getPublishedPages(2, undefined, 3)).articles[0].slug).toBe("articulo-3");
  });
  it("recupera los resultados de un tema en varios lotes cuando falta el indice", async () => {
    const expected = await getPublishedPages(1, "demografia");
    const expectedNext = await getPublishedPages(2, "demografia");
    topicError = Object.assign(new Error("The query requires an index"), { code: 9 });
    expect(await getPublishedPages(1, "demografia")).toEqual(expected);
    expect(await getPublishedPages(2, "demografia")).toEqual(expectedNext);
    expect(expected.articles).toHaveLength(12);
    expect(expected.hasMore).toBe(true);
    expect(expectedNext.articles).toHaveLength(3);
    expect(expectedNext.hasMore).toBe(false);
  });
  it("no oculta fallos de permisos u otros errores", async () => {
    topicError = Object.assign(new Error("Permission denied"), { code: 7 });
    await expect(getPublishedPages(1, "demografia")).rejects.toThrow("Permission denied");
  });
});

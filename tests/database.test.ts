import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

/** PostgreSQL embebido para validar la migracion real sin un Supabase remoto. */
const database = new PGlite();

beforeAll(async () => {
  await database.exec(
    "create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role;",
  );
  await database.exec(
    await readFile(
      new URL("../supabase/migrations/0001_initial.sql", import.meta.url),
      "utf8",
    ),
  );
  await database.exec(
    await readFile(new URL("../supabase/seed.sql", import.meta.url), "utf8"),
  );
}, 30000);

afterAll(async () => {
  await database.close();
});

describe("migracion, RLS y operaciones atomicas", () => {
  it("oculta borradores a anon y bloquea escrituras", async () => {
    await database.exec(
      "insert into pages(slug,title,meta_title,meta_description,answer_summary,content,topic_slug) values('prueba-privada','Privada','Privada','Descripcion','Resumen','{}','ciencia'); set role anon;",
    );
    try {
      expect((await database.query("select * from pages")).rows).toHaveLength(
        0,
      );
      await expect(
        database.exec(
          "insert into topics(slug,name) values('intruso','Intruso')",
        ),
      ).rejects.toThrow();
      await expect(
        database.exec("select * from claim_generation_job(3)"),
      ).rejects.toThrow();
    } finally {
      await database.exec("reset role");
    }
  });

  it("reclama una sola vez y reserva cuota antes de llamar a IA", async () => {
    await database.exec(
      "insert into generation_jobs(type,dedupe_key,payload,prompt_version) values('generate','prueba','{}','1.0.0')",
    );
    const claimed = await database.query<{ id: string; claim_token: string }>(
      "select * from claim_generation_job(3)",
    );
    expect(claimed.rows).toHaveLength(1);
    expect(
      (await database.query("select * from claim_generation_job(3)")).rows,
    ).toHaveLength(0);
    const job = claimed.rows[0];
    const reserved = await database.query<{ usage: string }>(
      "select reserve_ai_request($1,'modelo',1,1) as usage",
      [job.id],
    );
    expect(reserved.rows[0].usage).toBeTruthy();
    expect(
      (
        await database.query<{ usage: string | null }>(
          "select reserve_ai_request($1,'modelo',1,1) as usage",
          [job.id],
        )
      ).rows[0].usage,
    ).toBeNull();
    await expect(
      database.query(
        "select complete_generation($1,gen_random_uuid(),'prueba','ciencia','{}','[]','[]',0,'1.0.0')",
        [job.id],
      ),
    ).rejects.toThrow("Reclamacion caducada");
  });

  it("exige controles antes de aprobar y publica solo paginas aprobadas", async () => {
    const { rows } = await database.query<{ id: string }>(
      "select id from pages where slug='prueba-privada'",
    );
    await expect(
      database.query("select approve_page($1,'Editor')", [rows[0].id]),
    ).rejects.toThrow();
    await database.query(
      "insert into quality_checks(page_id,\"check\",passed,details) values($1,'schema',true,'Correcto')",
      [rows[0].id],
    );
    await expect(
      database.query("select approve_page($1,'Editor')", [rows[0].id]),
    ).rejects.toThrow();
    await database.query(
      "insert into quality_checks(page_id,\"check\",passed,details) select $1, name, true, 'Correcto' from unnest(array['structure','sources','duplicate','sensitive']) name",
      [rows[0].id],
    );
    await database.query("update pages set status='review' where id=$1", [
      rows[0].id,
    ]);
    await database.query("select approve_page($1,'Editor')", [rows[0].id]);
    expect(
      (await database.query("select * from publish_due_pages()")).rows,
    ).toEqual([{ slug: "prueba-privada", topic_slug: "ciencia" }]);
    await database.exec("set role anon");
    try {
      expect(
        (await database.query("select slug from pages")).rows,
      ).toHaveLength(1);
    } finally {
      await database.exec("reset role");
    }
  });

  it("guarda una generacion atomicamente y publica su red bidireccional", async () => {
    await database.exec(
      "insert into generation_jobs(type,dedupe_key,payload,prompt_version) values('generate','segunda-prueba','{}','1.0.0')",
    );
    const claimed = await database.query<{ id: string; claim_token: string }>(
      "select * from claim_generation_job(3)",
    );
    const job = claimed.rows[0];
    const content = {
      title: "Segunda pagina de ciencia",
      metaTitle: "Ciencia",
      metaDescription: "Descripcion",
      answerSummary: "Resumen",
      sections: [],
      faq: [],
      entities: ["Ciencia"],
      relatedTopics: [],
      sensitive: true,
    };
    const sources = [
      {
        title: "NASA",
        url: "https://www.nasa.gov/",
        accessedAt: new Date().toISOString(),
      },
    ];
    const checks = [
      "schema",
      "structure",
      "sources",
      "duplicate",
      "sensitive",
    ].map((check) => ({
      check,
      passed: check !== "sensitive",
      details: "Control de prueba",
    }));
    const saved = await database.query<{ id: string }>(
      "select complete_generation($1,$2,'segunda-prueba','ciencia',$3,$4,$5,80,'1.0.0') as id",
      [
        job.id,
        job.claim_token,
        JSON.stringify(content),
        JSON.stringify(sources),
        JSON.stringify(checks),
      ],
    );
    const pageId = saved.rows[0].id;
    expect(
      (
        await database.query(
          "select status,page_id from generation_jobs where id=$1",
          [job.id],
        )
      ).rows,
    ).toEqual([{ status: "completed", page_id: pageId }]);
    await expect(
      database.query(
        "select complete_generation($1,$2,'otra','ciencia',$3,'[]','[]',0,'1.0.0')",
        [job.id, job.claim_token, JSON.stringify(content)],
      ),
    ).rejects.toThrow();
    await database.exec("set role anon");
    try {
      expect(
        (await database.query("select * from page_sources")).rows,
      ).toHaveLength(0);
    } finally {
      await database.exec("reset role");
    }
    await database.query("select approve_page($1,'Editor responsable')", [
      pageId,
    ]);
    await database.query("select * from publish_due_pages()");
    expect(
      (await database.query("select * from page_links")).rows,
    ).toHaveLength(2);
    await database.exec("set role anon");
    try {
      expect(
        (await database.query("select * from page_sources")).rows,
      ).toHaveLength(1);
      expect(
        (await database.query("select * from page_links")).rows,
      ).toHaveLength(2);
    } finally {
      await database.exec("reset role");
    }
  });

  it("recupera workers caducados y cambia su token de reclamacion", async () => {
    const before = await database.query<{ id: string; claim_token: string }>(
      "select id,claim_token from generation_jobs where status='running' limit 1",
    );
    await database.query(
      "update generation_jobs set locked_at=now()-interval '11 minutes' where id=$1",
      [before.rows[0].id],
    );
    const after = await database.query<{ claim_token: string }>(
      "select * from claim_generation_job(3)",
    );
    expect(after.rows).toHaveLength(1);
    expect(after.rows[0].claim_token).not.toBe(before.rows[0].claim_token);
  });
});

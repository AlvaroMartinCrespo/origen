"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/lib/env";
import { createAdminSession, equalSecrets } from "@/lib/admin-session";
import { requireAdmin } from "@/lib/admin-auth";
import {
  archiveReviewedPage,
  getAdminPages,
  getAdminJobs,
  publishPageNow,
} from "@/modules/publishing";
import type { AdminCursor } from "@/modules/publishing/admin";
import { runGenerationJob } from "@/modules/jobs";
import { discoverTopics } from "@/modules/discovery";
import { documentKey } from "@/lib/firebase";
import { logError, logInfo, logWarn } from "@/lib/logger";

/** Fases de la creacion manual; se publican en la URL sin exponer detalles internos. */
type PublicationStep = "queue" | "generation" | "publication";

/**
 * Descubre actualidad y delega asunto, titulo y categoria en Gemini, sin datos manuales.
 * Cada fase se registra en consola del servidor; el detalle de un fallo nunca llega al navegador.
 * @returns Redirige al articulo creado o al panel con un resultado publico.
 */
export async function createPublication(): Promise<void> {
  await requireAdmin();
  const scope = "manual-publication";
  const startedAt = Date.now();
  const elapsed = () => `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;
  let step: PublicationStep = "queue";
  let destination = "/admin?creation=failed";
  logInfo(scope, "Inicio de la creacion manual");
  try {
    logInfo(scope, "Fase 1/3: encolando solicitud editorial");
    const queued = await discoverTopics(true);
    logInfo(scope, "Fase 1/3 completada", {
      discovered: queued.discovered,
      queued: queued.queued,
      slug: queued.slug,
      status: queued.status,
      feedErrors: queued.errors,
      elapsed: elapsed(),
    });
    if (!queued.queued || !queued.slug) {
      logWarn(scope, "No se encolo un trabajo nuevo; no se genera nada", {
        status: queued.status,
      });
      destination = "/admin?creation=pending";
    } else {
      step = "generation";
      logInfo(scope, "Fase 2/3: Gemini elige un enfoque y redacta el analisis", {
        slug: queued.slug,
      });
      const result = await runGenerationJob(documentKey(queued.slug));
      logInfo(scope, "Fase 2/3 completada", { ...result, elapsed: elapsed() });
      if ("pageId" in result) {
        step = "publication";
        logInfo(scope, "Fase 3/3: publicando", { pageId: result.pageId });
        logInfo(scope, "Fase 3/3 completada", {
          published: 1,
          elapsed: elapsed(),
        });
        destination = `/admin/${result.pageId}?creation=published`;
      } else if (result.status === "retry-or-failed") {
        logWarn(
          scope,
          "La generacion fallo; el estado y el error exacto estan en el registro de generacion y en la cola",
          { ...result },
        );
        destination = `/admin?creation=${result.retry === false ? "failed" : "pending"}&step=generation`;
      } else {
        logWarn(scope, "La generacion no produjo un articulo", { ...result });
        destination = `/admin?creation=${result.status === "deferred" ? "deferred" : "pending"}`;
      }
    }
    logInfo(scope, "Creacion manual terminada", {
      destination,
      elapsed: elapsed(),
    });
  } catch (error) {
    logError(scope, error, { step, elapsed: elapsed() });
    destination = `/admin?creation=failed&step=${step}`;
  }
  revalidatePath("/admin");
  redirect(destination);
}

/** Inicia una sesion httpOnly; Next valida el origen de las server actions. */
export async function login(form: FormData): Promise<void> {
  const supplied = form.get("secret");
  if (
    !env.ADMIN_SECRET ||
    typeof supplied !== "string" ||
    !equalSecrets(supplied, env.ADMIN_SECRET)
  )
    redirect("/admin?error=credentials");
  (await cookies()).set("origen_admin", createAdminSession(env.ADMIN_SECRET), {
    httpOnly: true,
    secure: new URL(env.NEXT_PUBLIC_SITE_URL).protocol === "https:",
    sameSite: "strict",
    path: "/",
    maxAge: 8 * 3600,
  });
  redirect("/admin");
}

/** Cierra la sesion en este navegador. */
export async function logout(): Promise<void> {
  (await cookies()).delete("origen_admin");
  redirect("/admin");
}

/** Publica inmediatamente una pagina existente sin solicitar un revisor. */
export async function publishPage(form: FormData): Promise<void> {
  await requireAdmin();
  const id = z.uuid().parse(form.get("id"));
  let published = false;
  try {
    const result = await publishPageNow(id);
    published = result.status === "published";
  } catch (error) {
    logError("manual-publication", error, { pageId: id, step: "publication" });
  }
  revalidatePath("/admin");
  revalidatePath(`/admin/${id}`);
  redirect(`/admin/${id}?${published ? "creation=published" : "error=publication"}`);
}

/** Archiva sin borrar historial; invalida tambien la antigua URL publica. */
export async function archivePage(form: FormData): Promise<void> {
  await requireAdmin();
  const id = z.uuid().parse(form.get("id"));
  revalidatePath(`/${await archiveReviewedPage(id)}`);
  revalidatePath("/", "layout");
  revalidatePath("/sitemap.xml");
  revalidatePath("/feed.xml");
  revalidatePath("/llms.txt");
  redirect("/admin");
}

/** Carga incremental privada; las consultas vuelven a verificar la sesion. */
export async function loadAdminPages(cursor: AdminCursor) {
  return getAdminPages(cursor);
}

export async function loadAdminJobs(cursor: AdminCursor) {
  return getAdminJobs(cursor);
}

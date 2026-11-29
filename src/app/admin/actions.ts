"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/lib/env";
import { createAdminSession, equalSecrets } from "@/lib/admin-session";
import { requireAdmin } from "@/lib/admin-auth";
import {
  approveReviewedPage,
  archiveReviewedPage,
  publishDuePages,
} from "@/modules/publishing";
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
        const publication = await publishDuePages(result.pageId);
        logInfo(scope, "Fase 3/3 completada", {
          published: publication.published,
          elapsed: elapsed(),
        });
        destination = `/admin/${result.pageId}?creation=${publication.published ? "published" : "review"}`;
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

/** Programa una pagina revisada; la transaccion vuelve a comprobar los controles. */
export async function approvePage(form: FormData): Promise<void> {
  await requireAdmin();
  const id = z.uuid().parse(form.get("id"));
  const reviewer = z
    .string()
    .trim()
    .min(3)
    .max(100)
    .parse(form.get("reviewer"));
  if (!(await approveReviewedPage(id, reviewer)))
    redirect(`/admin/${id}?error=quality`);
  revalidatePath("/admin");
  redirect("/admin");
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

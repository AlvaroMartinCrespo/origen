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

/**
 * Descubre actualidad y delega asunto, titulo y categoria en Gemini, sin datos manuales.
 * @returns Redirige al articulo creado o al panel con un resultado publico.
 */
export async function createPublication(): Promise<void> {
  await requireAdmin();
  let destination = "/admin?creation=failed";
  try {
    const queued = await discoverTopics(true);
    if (!queued.queued || !queued.slug) {
      destination = "/admin?creation=pending";
    } else {
      const result = await runGenerationJob(documentKey(queued.slug));
      if ("pageId" in result) {
        const publication = await publishDuePages(result.pageId);
        destination = `/admin/${result.pageId}?creation=${publication.published ? "published" : "review"}`;
      } else {
        destination = `/admin?creation=${result.status === "deferred" ? "deferred" : "pending"}`;
      }
    }
  } catch {
    destination = "/admin?creation=failed";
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

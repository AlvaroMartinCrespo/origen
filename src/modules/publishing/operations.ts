import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminDatabase } from "@/lib/supabase";

/** Publica solo paginas programadas tras aprobacion y renueva las rutas dependientes. */
export async function publishDuePages() {
  const { data, error } = await adminDatabase().rpc("publish_due_pages");
  if (error) throw new Error("No se pudo publicar el lote", { cause: error });
  const pages = z
    .array(z.object({ slug: z.string(), topic_slug: z.string() }))
    .parse(data);
  for (const page of pages) {
    revalidatePath(`/${page.slug}`);
    revalidatePath(`/tema/${page.topic_slug}`);
  }
  if (pages.length) {
    revalidatePath("/", "layout");
    revalidatePath("/sitemap.xml");
  }
  return { published: pages.length };
}

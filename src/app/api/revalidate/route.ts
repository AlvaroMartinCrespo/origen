import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isAuthorized } from "@/lib/http";

/** Revalidacion privada, limitada a rutas locales y con secreto distinto al cron. */
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (!isAuthorized(request, "revalidate"))
    return Response.json({ error: "No autorizado" }, { status: 401, headers });
  try {
    const { path } = z
      .object({
        path: z
          .string()
          .max(200)
          .regex(/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)?)?$/),
      })
      .parse(await request.json());
    revalidatePath(path);
    revalidatePath("/");
    revalidatePath("/sitemap.xml");
    return Response.json({ revalidated: true }, { headers });
  } catch {
    return Response.json({ error: "Ruta no valida" }, { status: 400, headers });
  }
}

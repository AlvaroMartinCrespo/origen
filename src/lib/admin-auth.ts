import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { validAdminSession } from "./admin-session";

/** Comprueba la sesion httpOnly de administracion, no una bandera del cliente. */
export async function isAdmin(): Promise<boolean> {
  return validAdminSession(
    (await cookies()).get("origen_admin")?.value,
    env.ADMIN_SECRET,
  );
}

/** Protege tanto lecturas privadas como todas las acciones de mutacion. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin");
}

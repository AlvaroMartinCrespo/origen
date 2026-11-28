import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env, requireEnv } from "@/lib/env";

/** Indica si el catalogo publico dispone de conexion configurada. */
export const hasDatabase = Boolean(
  env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/** Cliente sujeto a RLS; nunca utiliza privilegios de escritura. */
export function publicDatabase() {
  return createClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

/** Cliente privilegiado exclusivo de trabajos y operaciones autenticadas del servidor. */
export function adminDatabase() {
  return createClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

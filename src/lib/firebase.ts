import "server-only";
import { createHash } from "node:crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { env, requireEnv } from "@/lib/env";

/** Indica si el catalogo tiene un proyecto de Firebase configurado. */
export const hasDatabase = Boolean(env.FIREBASE_PROJECT_ID);

/** Genera identificadores deterministas sin barras para deduplicar URLs y slugs. */
export function documentKey(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Reutiliza Firestore en el servidor; admite credenciales del entorno de Google. */
export function adminDatabase() {
  const projectId = requireEnv("FIREBASE_PROJECT_ID");
  const app = getApps().find((candidate) => candidate.name === "origen");
  return getFirestore(
    app ??
      initializeApp(
        {
          projectId,
          ...(env.FIREBASE_CLIENT_EMAIL || env.FIREBASE_PRIVATE_KEY
            ? {
                credential: cert({
                  projectId,
                  clientEmail: requireEnv("FIREBASE_CLIENT_EMAIL"),
                  privateKey: requireEnv("FIREBASE_PRIVATE_KEY").replace(
                    /\\n/g,
                    "\n",
                  ),
                }),
              }
            : {}),
        },
        "origen",
      ),
  );
}
